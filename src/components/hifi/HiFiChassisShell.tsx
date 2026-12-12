import React, { useEffect } from 'react';
import type { ChassisFinish, LampColor } from '../../lms/types';

export interface HiFiChassisShellProps {
  finish: ChassisFinish;
  lampColor: LampColor;
  woodCabinet: boolean;
  motionEffects: boolean;
  statusLedState?: 'normal' | 'amber' | 'red';
  powerOn?: boolean;
  stereoLocked?: boolean;
  children: React.ReactNode;
}

export const HiFiChassisShell: React.FC<HiFiChassisShellProps> = ({
  finish,
  lampColor,
  woodCabinet,
  motionEffects,
  statusLedState = 'normal',
  powerOn = true,
  stereoLocked = false,
  children,
}) => {
  const cabinetAttr = woodCabinet ? 'on' : 'off';
  const motionAttr = motionEffects ? 'on' : 'off';

  // Mirror theme attributes onto <html> so native <dialog> top-layer modals & root tokens stay synced
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.dataset.finish = finish;
    root.dataset.lamp = lampColor;
    root.dataset.cabinet = cabinetAttr;
    root.dataset.motion = motionAttr;
  }, [finish, lampColor, cabinetAttr, motionAttr]);

  const statusJewelColor =
    statusLedState === 'red'
      ? 'red'
      : statusLedState === 'amber'
        ? 'amber'
        : powerOn
          ? 'lamp'
          : 'off';

  return (
    <div
      className="hifi-chassis-root"
      data-finish={finish}
      data-lamp={lampColor}
      data-cabinet={cabinetAttr}
      data-motion={motionAttr}
    >
      <div className="hifi-cabinet-frame">
        {/* Top Oiled Walnut Lip & Cooling Louver Grille (Desktop >= 768px w/ Cabinet On) */}
        <div className="hifi-cabinet-louver" aria-hidden="true">
          <div className="hifi-louver-slots" />
          <span className="hifi-engraved text-[10px] tracking-[0.2em] text-[#D7BFA4] opacity-80">
            VENTILATED CHASSIS
          </span>
          <div className="hifi-louver-slots" />
        </div>

        {/* Main Receiver Body flanked by Oiled American Walnut Side Cheeks */}
        <div className="hifi-cabinet-body">
          <div
            className="hifi-cabinet-cheek hifi-cabinet-cheek-left"
            aria-hidden="true"
          />

          <div className="hifi-faceplate">{children}</div>

          <div
            className="hifi-cabinet-cheek hifi-cabinet-cheek-right"
            aria-hidden="true"
          />
        </div>

        {/* Bottom Machined Receiver Nameplate & Jewel Indicators (Desktop >= 768px w/ Cabinet On) */}
        <div className="hifi-cabinet-nameplate" aria-hidden="true">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="hifi-jewel"
                data-color={statusJewelColor}
                data-lit={powerOn || statusLedState !== 'normal' ? 'true' : 'false'}
              />
              <span className="hifi-engraved text-[11px] tracking-[0.14em] text-[#EBDCC8]">
                POWER
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <span
                className="hifi-jewel"
                data-color={stereoLocked ? 'stereo' : 'off'}
                data-lit={stereoLocked ? 'true' : 'false'}
              />
              <span className="hifi-engraved text-[11px] tracking-[0.14em] text-[#EBDCC8]">
                STEREO
              </span>
            </span>
          </div>

          <span className="hifi-engraved truncate text-[11px] tracking-[0.18em] text-[#E6D4BC]">
            STEREOPHONIC INTEGRATED NETWORK RECEIVER // MODEL SF-79
          </span>

          <div className="hidden items-center gap-2 lg:flex">
            <span className="hifi-mono text-[10px] tracking-[0.12em] text-[#CBB59B]">
              {finish === 'silverface' ? 'ANODIZED ALU' : 'OBSIDIAN GLASS'} ·{' '}
              {lampColor === 'blue' ? 'SAPPHIRE LAMP' : 'INCANDESCENT AMBER'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HiFiChassisShell;
