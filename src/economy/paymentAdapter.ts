/**
 * Pluggable PaymentAdapter architecture (Safe Sandbox / Test Mode).
 *
 * SECURITY RULE:
 * Never embed live payment gateway secret keys (e.g., Stripe sk_live_*) in client bundles.
 * A production adapter should open a provider Checkout session and send the resulting
 * session/receipt token to a trusted backend endpoint (`POST /api/verify-purchase`) which
 * verifies webhook/payment signatures before crediting Diamonds in the database.
 */

export interface DiamondBundle {
  id: string;
  name: string;
  diamonds: number;
  bonusDiamonds: number;
  displayPrice: string;
  tagline: string;
  popular?: boolean;
}

export interface PurchaseVerificationPayload {
  orderId: string;
  bundleId: string;
  playerId: string;
  provider: 'sandbox' | 'stripe' | 'local_checkout';
  receiptToken: string;
  timestamp: string;
}

export interface PurchaseResult {
  success: boolean;
  sandbox: boolean;
  orderId: string;
  creditedDiamonds: number;
  verificationEndpoint: string;
  message: string;
}

export interface PaymentAdapter {
  readonly providerId: 'sandbox' | 'stripe' | 'local_checkout';
  readonly isSandbox: boolean;
  readonly verifyEndpoint: string;
  getBundles(): DiamondBundle[];
  purchaseBundle(bundleId: string, playerId: string): Promise<PurchaseResult>;
}

export const DIAMOND_BUNDLES: DiamondBundle[] = [
  {
    id: 'bundle-spark',
    name: 'Handful of Diamonds',
    diamonds: 60,
    bonusDiamonds: 0,
    displayPrice: '$1.99 (Sandbox)',
    tagline: 'Great for a quick hat or trail unlock.',
  },
  {
    id: 'bundle-explorer',
    name: 'Explorer’s Pouch',
    diamonds: 160,
    bonusDiamonds: 25,
    displayPrice: '$4.99 (Sandbox)',
    tagline: 'Covers Glider Wings, Sprint Boots & more.',
    popular: true,
  },
  {
    id: 'bundle-starfarer',
    name: 'Starfarer’s Chest',
    diamonds: 360,
    bonusDiamonds: 80,
    displayPrice: '$9.99 (Sandbox)',
    tagline: 'Unlock pets, relics & mythic cosmetics.',
  },
];

/**
 * Safe Sandbox/Test Mode PaymentAdapter simulator.
 * Simulates checkout + server receipt verification contract (`POST /api/verify-purchase`)
 * without charging real money or storing secret credentials on the client.
 */
export class SandboxPaymentAdapter implements PaymentAdapter {
  readonly providerId = 'sandbox' as const;
  readonly isSandbox = true;
  readonly verifyEndpoint = 'POST /api/verify-purchase';

  getBundles(): DiamondBundle[] {
    return DIAMOND_BUNDLES;
  }

  async purchaseBundle(bundleId: string, playerId: string): Promise<PurchaseResult> {
    const bundle = DIAMOND_BUNDLES.find((b) => b.id === bundleId);
    if (!bundle) {
      return {
        success: false,
        sandbox: true,
        orderId: '',
        creditedDiamonds: 0,
        verificationEndpoint: this.verifyEndpoint,
        message: 'Selected diamond bundle not found.',
      };
    }

    // Simulate network round-trip to checkout + backend verification hook
    await new Promise((resolve) => window.setTimeout(resolve, 420));

    const orderId = `sbx_${Date.now()}_${Math.floor(Math.random() * 9000 + 1000)}`;
    const verificationPayload: PurchaseVerificationPayload = {
      orderId,
      bundleId: bundle.id,
      playerId,
      provider: this.providerId,
      receiptToken: `sandbox_receipt_${orderId}`,
      timestamp: new Date().toISOString(),
    };

    // NOTE FOR PHASE 4 BACKEND INTEGRATION:
    // Replace this simulated approval with:
    //   const res = await fetch('/api/verify-purchase', {
    //     method: 'POST',
    //     headers: { 'Content-Type': 'application/json' },
    //     body: JSON.stringify(verificationPayload),
    //   });
    //   const verified = await res.json();
    void verificationPayload;

    const total = bundle.diamonds + bundle.bonusDiamonds;
    return {
      success: true,
      sandbox: true,
      orderId,
      creditedDiamonds: total,
      verificationEndpoint: this.verifyEndpoint,
      message: `Sandbox purchase verified (${orderId}). Credited +${total} Diamonds.`,
    };
  }
}

export const defaultPaymentAdapter: PaymentAdapter = new SandboxPaymentAdapter();
