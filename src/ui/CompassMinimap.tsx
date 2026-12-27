import { useEffect, useState, type MutableRefObject } from 'react';
import type { PlayerTelemetry } from '../player';
import type { PingBeacon, RemotePlayerSnapshot } from '../multiplayer';
import { WORLD_REGIONS, getRegionAt } from '../world';

export interface CompassMinimapProps {
  telemetryRef: MutableRefObject<PlayerTelemetry>;
  remotePeers?: RemotePlayerSnapshot[];
  pings?: PingBeacon[];
}

const CARDINALS = [
  { label: 'N', deg: 0 },
  { label: 'NE', deg: 45 },
  { label: 'E', deg: 90 },
  { label: 'SE', deg: 135 },
  { label: 'S', deg: 180 },
  { label: 'SW', deg: 225 },
  { label: 'W', deg: 270 },
  { label: 'NW', deg: 315 },
];

function wrapDeg(d: number): number {
  let r = d % 360;
  if (r > 180) r -= 360;
  if (r < -180) r += 360;
  return r;
}

/**
 * Crisp glassmorphism Compass Ribbon and circular Minimap radar showing
 * world regions, live remote peers, and active Ping Beacons.
 */
export function CompassMinimap({
  telemetryRef,
  remotePeers = [],
  pings = [],
}: CompassMinimapProps) {
  const [snap, setSnap] = useState({
    x: 0,
    z: 11.2,
    headingDeg: 0,
    regionName: 'Nexus Square',
    regionColor: '#ffd479',
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      const t = telemetryRef.current;
      const headingDeg = (((-t.cameraYaw * 180) / Math.PI) % 360 + 360) % 360;
      const region = getRegionAt(t.x, t.z);
      setSnap({
        x: t.x,
        z: t.z,
        headingDeg,
        regionName: region.name,
        regionColor: region.color,
      });
    }, 66);
    return () => window.clearInterval(id);
  }, [telemetryRef]);

  const mapScale = 34 / 78;

  return (
    <div className="compass-cluster">
      <div className="glass-pill compass-ribbon" aria-label="Compass">
        <div className="compass-track">
          {CARDINALS.map((c) => {
            const diff = wrapDeg(c.deg - snap.headingDeg);
            if (Math.abs(diff) > 85) return null;
            const leftPct = 50 + (diff / 85) * 46;
            const isMajor = c.label.length === 1;
            return (
              <span
                key={c.label}
                className={isMajor ? 'compass-tick major' : 'compass-tick'}
                style={{ left: `${leftPct}%` }}
              >
                {c.label}
              </span>
            );
          })}
          <span className="compass-center-caret" />
        </div>
        <div className="compass-region-row">
          <span className="region-dot" style={{ background: snap.regionColor }} />
          <span className="region-name">{snap.regionName}</span>
        </div>
      </div>

      {/* Circular Minimap Radar */}
      <div className="glass-circle minimap" aria-label="World minimap">
        <span className="minimap-n">N</span>
        {WORLD_REGIONS.map((r) => (
          <span
            key={r.id}
            className="minimap-landmark"
            title={r.name}
            style={{
              left: `${42 + r.x * mapScale}px`,
              top: `${42 + r.z * mapScale}px`,
              background: r.color,
            }}
          />
        ))}
        {/* Live Remote Peers */}
        {remotePeers.map((peer) => (
          <span
            key={peer.id}
            className="minimap-peer"
            title={peer.displayName}
            style={{
              left: `${42 + peer.x * mapScale}px`,
              top: `${42 + peer.z * mapScale}px`,
              background: peer.customization.capeColor,
            }}
          />
        ))}
        {/* Active Ping Beacons */}
        {pings.map((ping) => (
          <span
            key={ping.id}
            className="minimap-ping"
            title={`${ping.label} (${ping.senderName})`}
            style={{
              left: `${42 + ping.x * mapScale}px`,
              top: `${42 + ping.z * mapScale}px`,
            }}
          />
        ))}
        {/* Local Player Chevron */}
        <span
          className="minimap-player"
          style={{
            left: `${42 + snap.x * mapScale}px`,
            top: `${42 + snap.z * mapScale}px`,
            transform: `translate(-50%, -50%) rotate(${snap.headingDeg}deg)`,
          }}
        />
      </div>
    </div>
  );
}
