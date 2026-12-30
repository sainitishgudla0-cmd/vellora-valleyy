"use client";

import s from "./insights.module.css";
import { useInsightsTheme } from "./theme";

const Bone = ({ w, h, r = 8 }: { w: number | string; h: number; r?: number }) => <span className={s.bone} style={{ width: w, height: h, borderRadius: r }} />;

function CardBones({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <div className={`${s.glass} ${s.card} ${className}`}>
      <div className={s.cardHead}>
        <Bone w={110} h={14} />
      </div>
      {children}
    </div>
  );
}

const Rows = ({ n, h }: { n: number; h: number }) => (
  <div className={s.fill} style={{ gap: 10 }}>
    {Array.from({ length: n }, (_, i) => (
      <Bone key={i} w={`${100 - ((i * 13) % 30)}%`} h={h} />
    ))}
  </div>
);

/** Placeholder with the dashboard's own layout, shown while the figures load or the date range changes. */
export function InsightsSkeleton() {
  const theme = useInsightsTheme();
  return (
    <div className={s.root} data-theme={theme} role="status" aria-label="Loading insights">
      <div className={s.layout} aria-hidden>
        <div className={`${s.glass} ${s.sidebar}`}>
          <div className={s.sideInner} style={{ gap: 18 }}>
            <Bone w={150} h={30} r={9} />
            {Array.from({ length: 7 }, (_, i) => (
              <Bone key={i} w={`${85 - ((i * 17) % 35)}%`} h={14} />
            ))}
          </div>
        </div>
        <div className={s.main}>
          <div className={`${s.glass} ${s.topbar}`}>
            <Bone w={120} h={14} />
            <Bone w={210} h={32} r={99} />
          </div>
          <div className={s.kpis}>
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className={`${s.glass} ${s.kpi}`} style={{ gap: 10 }}>
                <Bone w="55%" h={11} />
                <Bone w="75%" h={26} />
                <Bone w="45%" h={11} />
              </div>
            ))}
          </div>
          <div className={s.grid}>
            <CardBones className={s.wChart}>
              <Bone w="100%" h={270} r={14} />
            </CardBones>
            <CardBones className={s.wSide}>
              <Rows n={7} h={14} />
            </CardBones>
            <CardBones className={s.wSide}>
              <div className={s.donut}>
                <Bone w={136} h={136} r={99} />
              </div>
            </CardBones>
            <CardBones className={s.wProducts}>
              <Rows n={5} h={38} />
            </CardBones>
            <CardBones className={s.wActivity}>
              <Rows n={6} h={34} />
            </CardBones>
            <CardBones className={s.wMix}>
              <Rows n={4} h={24} />
            </CardBones>
          </div>
        </div>
      </div>
    </div>
  );
}
