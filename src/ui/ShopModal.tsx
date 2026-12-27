import { useState } from 'react';
import {
  STORE_CATALOG,
  defaultPaymentAdapter,
  type CapeStyleId,
  type DiamondBundle,
  type PlayerProgressionSnapshot,
  type ShopCatalogItem,
  type SocialCollectibleId,
  type StoreCategory,
  type UpgradeId,
} from '../economy';
import type { EmoteId, HatId, TrailId } from '../player';

export type ShopTabId = StoreCategory | 'get-diamonds';

export interface ShopModalProps {
  initialTab?: ShopTabId;
  progression: PlayerProgressionSnapshot;
  onPurchaseItem: (item: ShopCatalogItem) => void;
  onEquipItem: (item: ShopCatalogItem) => void;
  onDeploySocial: (kind: 'campfire' | 'portable-bench') => void;
  onToggleMagnifyingRelic: () => void;
  onSandboxPurchaseDiamonds: (bundle: DiamondBundle) => Promise<void>;
  onClose: () => void;
}

export function ShopModal({
  initialTab = 'cosmetics',
  progression,
  onPurchaseItem,
  onEquipItem,
  onDeploySocial,
  onToggleMagnifyingRelic,
  onSandboxPurchaseDiamonds,
  onClose,
}: ShopModalProps) {
  const [activeTab, setActiveTab] = useState<ShopTabId>(initialTab);
  const [purchasingBundleId, setPurchasingBundleId] = useState<string | null>(null);
  const [sandboxNotice, setSandboxNotice] = useState<string | null>(null);

  const bundles = defaultPaymentAdapter.getBundles();

  const isOwned = (item: ShopCatalogItem): boolean => {
    switch (item.subType) {
      case 'hat':
        return progression.unlockedHats.includes(item.value as HatId);
      case 'cape':
        return progression.unlockedCapes.includes(item.value as CapeStyleId);
      case 'trail':
        return progression.unlockedTrails.includes(item.value as TrailId);
      case 'emote':
        return progression.unlockedEmotes.includes(item.value as EmoteId);
      case 'upgrade':
        return progression.unlockedUpgrades.includes(item.value as UpgradeId);
      case 'deployable':
      case 'pet':
        return progression.unlockedSocial.includes(item.value as SocialCollectibleId);
    }
  };

  const isEquipped = (item: ShopCatalogItem): boolean => {
    switch (item.subType) {
      case 'hat':
        return progression.customization.hat === item.value;
      case 'cape':
        return progression.equippedCapeStyle === item.value;
      case 'trail':
        return progression.customization.trail === item.value;
      case 'pet':
        return progression.equippedPet === item.value;
      case 'upgrade':
        if (item.value === 'magnifying-relic') return progression.magnifyingRelicActive;
        return progression.unlockedUpgrades.includes(item.value as UpgradeId);
      default:
        return false;
    }
  };

  const handleBuyDiamonds = async (bundle: DiamondBundle) => {
    if (purchasingBundleId) return;
    setPurchasingBundleId(bundle.id);
    setSandboxNotice(null);
    try {
      await onSandboxPurchaseDiamonds(bundle);
      setSandboxNotice(
        `Sandbox verification complete via ${defaultPaymentAdapter.verifyEndpoint}. +${bundle.diamonds + bundle.bonusDiamonds} Diamonds credited!`,
      );
    } finally {
      setPurchasingBundleId(null);
    }
  };

  const itemsForTab =
    activeTab === 'get-diamonds'
      ? []
      : STORE_CATALOG.filter((item) => item.category === activeTab);

  return (
    <div className="modal-backdrop hud-interactive" onClick={onClose}>
      <div className="glass-card modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="modal-kicker">Diamond Shop Pavilion & Outfitter</span>
            <h2>Upgrades, Cosmetics & Diamonds</h2>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="shop-wallet-bar">
          <span className="currency-pill diamond">
            <span className="gem-icon">◆</span> {progression.wallet.diamonds} Diamonds
          </span>
          <span className="currency-pill coin">
            <span className="coin-icon">●</span> {progression.wallet.sunCoins} Sun Coins
          </span>
        </div>

        {/* Store Tabs */}
        <div className="shop-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cosmetics'}
            className={`tab-btn ${activeTab === 'cosmetics' ? 'active' : ''}`}
            onClick={() => setActiveTab('cosmetics')}
          >
            Cosmetics
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'upgrades'}
            className={`tab-btn ${activeTab === 'upgrades' ? 'active' : ''}`}
            onClick={() => setActiveTab('upgrades')}
          >
            Exploration
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'social'}
            className={`tab-btn ${activeTab === 'social' ? 'active' : ''}`}
            onClick={() => setActiveTab('social')}
          >
            Social & Pets
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'get-diamonds'}
            className={`tab-btn accent ${activeTab === 'get-diamonds' ? 'active' : ''}`}
            onClick={() => setActiveTab('get-diamonds')}
          >
            ◆ Get Diamonds
          </button>
        </div>

        {activeTab !== 'get-diamonds' ? (
          <div className="shop-grid">
            {itemsForTab.map((item) => {
              const owned = isOwned(item);
              const equipped = isEquipped(item);
              const canAfford =
                progression.wallet.diamonds >= item.diamondCost &&
                progression.wallet.sunCoins >= item.coinCost;

              const actionLabel = (() => {
                if (!owned) {
                  const parts: string[] = [];
                  if (item.diamondCost > 0) parts.push(`◆ ${item.diamondCost}`);
                  if (item.coinCost > 0) parts.push(`● ${item.coinCost}`);
                  return `Unlock · ${parts.join(' + ')}`;
                }
                if (item.subType === 'deployable') return 'Place Here';
                if (item.subType === 'emote') return 'Unlocked (Emotes)';
                if (item.value === 'magnifying-relic') {
                  return progression.magnifyingRelicActive ? 'Beacons ON (Toggle)' : 'Beacons OFF (Toggle)';
                }
                if (item.subType === 'upgrade') return 'Active Upgrade ✓';
                return equipped ? 'Equipped ✓' : 'Equip';
              })();

              return (
                <div key={item.id} className="shop-item-card">
                  <div className="shop-item-head">
                    <strong>{item.name}</strong>
                    <span className={`rarity-tag ${item.rarity}`}>{item.rarity}</span>
                  </div>
                  <p>{item.description}</p>
                  <button
                    type="button"
                    className={`shop-buy-btn ${owned ? 'owned' : ''}`}
                    disabled={
                      (!owned && !canAfford) ||
                      (owned && item.subType === 'emote') ||
                      (owned && item.subType === 'upgrade' && item.value !== 'magnifying-relic')
                    }
                    onClick={() => {
                      if (!owned) {
                        onPurchaseItem(item);
                      } else if (item.subType === 'deployable') {
                        onDeploySocial(item.value as 'campfire' | 'portable-bench');
                        onClose();
                      } else if (item.value === 'magnifying-relic') {
                        onToggleMagnifyingRelic();
                      } else {
                        onEquipItem(item);
                      }
                    }}
                  >
                    {actionLabel}
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="diamonds-tab-content">
            <div className="earn-free-banner">
              <strong>✦ Earn Diamonds free by solving mysteries &amp; learning quests.</strong>
              <p>
                Every clue totem, crystal vein, Astrolabe puzzle, Keeper’s Trial tier, and Co-op mystery awards free Diamonds!
              </p>
            </div>

            <div className="sandbox-badge-row">
              <span className="sandbox-pill">Sandbox / Test Mode</span>
              <span className="verify-hook-label">
                Backend verification hook: <code>{defaultPaymentAdapter.verifyEndpoint}</code>
              </span>
            </div>

            <div className="bundle-grid">
              {bundles.map((bundle) => (
                <div key={bundle.id} className={`bundle-card ${bundle.popular ? 'popular' : ''}`}>
                  {bundle.popular && <span className="popular-tag">Most Popular</span>}
                  <div className="bundle-amount">
                    <span className="gem-icon">◆</span> {bundle.diamonds}
                    {bundle.bonusDiamonds > 0 && (
                      <span className="bundle-bonus">+{bundle.bonusDiamonds} Bonus</span>
                    )}
                  </div>
                  <strong>{bundle.name}</strong>
                  <p>{bundle.tagline}</p>
                  <button
                    type="button"
                    className="primary-cta-btn"
                    disabled={purchasingBundleId !== null}
                    onClick={() => handleBuyDiamonds(bundle)}
                  >
                    {purchasingBundleId === bundle.id ? 'Verifying...' : bundle.displayPrice}
                  </button>
                </div>
              ))}
            </div>

            {sandboxNotice && <div className="solved-banner">{sandboxNotice}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
