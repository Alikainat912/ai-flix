import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';

const PRODUCT_ID = 'aiflix_premium';

// Capgo returns PURCHASED on current Android plugin versions; older builds may return 1.
function isCompletedPurchase(purchaseState) {
  return purchaseState === 'PURCHASED' || purchaseState === '1' || purchaseState === 1;
}

async function assertAndroidBilling() {
  if (Capacitor.getPlatform() !== 'android') {
    throw new Error('AI FLIX subscriptions are available in the Android app through Google Play.');
  }
  const { isBillingSupported } = await NativePurchases.isBillingSupported();
  if (!isBillingSupported) {
    throw new Error('Google Play Billing is not available on this device. Install AI FLIX from a Google Play testing track and try again.');
  }
}

async function verifyWithServer(supabase, purchaseToken) {
  const { data, error } = await supabase.functions.invoke('verify-play-purchase', {
    body: { purchaseToken, productId: PRODUCT_ID },
  });
  if (error) {
    // Supabase wraps non-2xx function responses in FunctionsHttpError.
    // Read the function's JSON response so the app can show the actual reason.
    let detail = error.message || 'Could not verify your Google Play purchase.';
    try {
      const response = error.context;
      if (response && typeof response.clone === 'function') {
        const body = await response.clone().json();
        if (body?.error) detail = body.error;
      }
    } catch {
      // Keep the original error if the response body is unavailable.
    }
    throw new Error(detail);
  }
  if (!data?.verified) throw new Error(data?.error || 'Google Play did not confirm this subscription.');
  return data;
}

export async function purchaseAndVerifyPlan({ supabase, userId, basePlanId }) {
  await assertAndroidBilling();

  const { products } = await NativePurchases.getProducts({
    productIdentifiers: [PRODUCT_ID],
    productType: PURCHASE_TYPE.SUBS,
  });
  const selectedOffer = (products || []).find(
    (product) =>
      product.planIdentifier === PRODUCT_ID &&
      product.identifier === basePlanId
  );
  if (!selectedOffer) {
    const returnedPlans = (products || []).map((product) =>
      `${product.planIdentifier || 'unknown product'} / ${product.identifier || 'unknown base plan'}`
    );
    const detail = returnedPlans.length
      ? ` Google Play returned: ${returnedPlans.join('; ')}.`
      : ' Google Play returned no subscription products for aiflix_premium.';
    throw new Error(
      `AI FLIX could not match the selected base plan (${basePlanId}).${detail} Confirm the app is installed from the Google Play testing track and the subscription is active.`
    );
  }

  const transaction = await NativePurchases.purchaseProduct({
    productIdentifier: PRODUCT_ID,
    planIdentifier: basePlanId,
    offerToken: selectedOffer.offerToken || undefined,
    productType: PURCHASE_TYPE.SUBS,
    appAccountToken: userId,
  });

  if (!isCompletedPurchase(transaction.purchaseState) || !transaction.purchaseToken) {
    throw new Error('Google Play has not completed this payment. If you chose a pending payment method, wait for confirmation before trying again.');
  }

  // Google Play verification is authoritative. Do not unlock premium from the
  // client purchase result alone.
  return await verifyWithServer(supabase, transaction.purchaseToken);
}

export async function restoreAndVerifyPurchases({ supabase, userId }) {
  await assertAndroidBilling();
  await NativePurchases.restorePurchases();

  const { purchases } = await NativePurchases.getPurchases({
    productType: PURCHASE_TYPE.SUBS,
    appAccountToken: userId,
  });

  const matchingPurchases = (purchases || []).filter(
    (purchase) =>
      purchase.productIdentifier === PRODUCT_ID &&
      isCompletedPurchase(purchase.purchaseState) &&
      purchase.purchaseToken
  );

  if (!matchingPurchases.length) {
    throw new Error('No completed AI FLIX Premium purchase was found for this Google Play account.');
  }

  let lastVerified = null;
  for (const purchase of matchingPurchases) {
    lastVerified = await verifyWithServer(supabase, purchase.purchaseToken);
  }
  return lastVerified;
}

export async function openGooglePlaySubscriptionManagement() {
  await assertAndroidBilling();
  await NativePurchases.manageSubscriptions();
}
