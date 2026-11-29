(function (root, factory) {
  const rules = factory();
  if (typeof module === "object" && module.exports) module.exports = rules;
  if (root) root.CyclingWorkoutRules = rules;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  /** Classifies a written workout as easy, moderate, or hard by session intent. */
  function classifySession(text) {
    const normalized = String(text || "").toLowerCase();
    if (/vo2|vo₂|threshold|sweet spot|interval|sprint|aerobic capacity|race-like/.test(normalized)) {
      return "hard";
    }
    if (/z2|steady|endurance|aerobic benchmark|tempo|stamina/.test(normalized)) {
      return "moderate";
    }
    if (/z1|recovery|easy|rest|warm-up|cool-down/.test(normalized)) {
      return "easy";
    }
    return "easy";
  }

  /** Maps the 18-week beginner plan into period and intensity phases. */
  function getPhase(weekNumber) {
    const week = Number(weekNumber);
    if (week >= 1 && week <= 3) return "Preparation / Base 1";
    if (week >= 4 && week <= 6) return "Base 1 / aerobic consistency";
    if (week >= 7 && week <= 9) return "Base 2 / pyramidal durability";
    if (week >= 10 && week <= 12) return "Base 3 / threshold development";
    if (week >= 13 && week <= 15) return "Build / polarized";
    if (week >= 16 && week <= 17) return "Peak preparation";
    if (week === 18) return "Easy consolidation";
    return "Unscheduled";
  }

  /** Maps the plan to strength-endurance/force/maintenance phases. */
  function getStrengthPhase(weekNumber) {
    const week = Number(weekNumber);
    if (week >= 1 && week <= 3) return "Anatomical adaptation";
    if (week >= 4 && week <= 6) return "Muscular endurance";
    if (week >= 7 && week <= 10) return "Muscular force";
    if (week >= 11) return "Strength maintenance";
    return "No strength phase";
  }

  /** Counts workout-session intent for the Base pyramidal / Build polarized progression. */
  function getIntensityDistribution(sessionTexts) {
    const counts = { easy: 0, moderate: 0, hard: 0 };
    for (const text of sessionTexts || []) {
      counts[classifySession(text)] += 1;
    }
    const total = counts.easy + counts.moderate + counts.hard;
    if (!total) return { counts, easyPercent: 0, hardPercent: 0, method: "none" };
    const easyPercent = Math.round((counts.easy / total) * 100);
    const hardPercent = Math.round((counts.hard / total) * 100);
    const method = counts.moderate >= counts.hard ? "pyramidal" : "polarized";
    return { counts, easyPercent, hardPercent, method };
  }

  /** Converts recent sleep, fatigue, and soreness entries into a conservative volume gate. */
  function assessRecoveryRisk(recoveryEntries, referenceDate) {
    const entries = (recoveryEntries || [])
      .filter(entry => entry && entry.date)
      .sort((a, b) => b.date.localeCompare(a.date));
    const cutoff = referenceDate
      ? new Date(`${referenceDate}T12:00:00`)
      : new Date();
    if (Number.isNaN(cutoff.getTime())) return { risk: "low", reasons: [], multiplier: 1 };

    const cutoffText = [
      cutoff.getFullYear(),
      String(cutoff.getMonth() + 1).padStart(2, "0"),
      String(cutoff.getDate()).padStart(2, "0"),
    ].join("-");

    const recent = entries.filter(entry => entry.date <= cutoffText).slice(0, 7);
    const reasons = [];
    let riskScore = 0;

    for (const entry of recent) {
      if (Number(entry.sleepHours) > 0 && Number(entry.sleepHours) < 6) {
        riskScore += 1;
        reasons.push("low sleep");
        break;
      }
    }
    for (const entry of recent) {
      if (Number(entry.fatigue) >= 4) {
        riskScore += 2;
        reasons.push("high fatigue");
        break;
      }
    }
    for (const entry of recent) {
      if (Number(entry.soreness) >= 4) {
        riskScore += 2;
        reasons.push("high soreness");
        break;
      }
    }

    if (riskScore >= 4) return { risk: "high", reasons: [...new Set(reasons)], multiplier: 0.65 };
    if (riskScore >= 2) return { risk: "moderate", reasons: [...new Set(reasons)], multiplier: 0.8 };
    return { risk: "low", reasons: [...new Set(reasons)], multiplier: 1 };
  }

  /** Combines deload/taper factors with the athlete's latest recovery risk. */
  function getVolumeMultiplier(weekNumber, recoveryRisk) {
    const week = Number(weekNumber);
    let multiplier = 1;
    if ([4, 8, 12, 16].includes(week)) multiplier = 0.7;
    if (week === 18) multiplier = 0.75;
    if (recoveryRisk && recoveryRisk.multiplier) {
      multiplier = Math.min(multiplier, recoveryRisk.multiplier);
    }
    return Math.round(multiplier * 100) / 100;
  }

  /** Chooses session-specific warm-up guidance; it never replaces an event-specific protocol. */
  function getWarmUp(sessionText) {
    const text = String(sessionText || "").toLowerCase();
    if (/vo2|vo₂/.test(text)) return "15 min easy, then 3 × 1 min gradual builds";
    if (/threshold|sweet spot|interval/.test(text)) return "15 min easy, including 2 × 1 min build efforts";
    if (/benchmark/.test(text)) return "10 min easy spinning";
    if (/z2|endurance|long|steady/.test(text)) return "10 min easy spinning";
    if (/z1|recovery|easy/.test(text)) return "5 min easy spinning";
    return "10 min easy spinning";
  }

  /** Chooses a conservative cool-down based on the primary workout intensity. */
  function getCoolDown(sessionText) {
    const text = String(sessionText || "").toLowerCase();
    if (/vo2|vo₂/.test(text)) return "10–15 min easy spinning";
    if (/threshold|sweet spot|interval/.test(text)) return "10 min easy spinning";
    if (/z2|endurance|long|steady/.test(text)) return "10 min easy spinning";
    return "5–10 min easy spinning";
  }

  /** Converts an athlete-selected limiter into a concise training emphasis. */
  function getLimiterEmphasis(limiter) {
    const normalized = String(limiter || "").toLowerCase();
    if (!normalized || normalized === "none") {
      return "Maintain strengths and develop general aerobic fitness";
    }
    if (normalized.includes("climb")) return "Use limiter work for sustained climbing, cadence, and repeatable threshold";
    if (normalized.includes("surge")) return "Use limiter work for short repeated high-intensity efforts";
    if (normalized.includes("aerobic")) return "Use limiter work for aerobic durability and fatigue resistance";
    return `Prioritize ${normalized} while maintaining general strengths`;
  }

  return {
    clamp,
    classifySession,
    getPhase,
    getStrengthPhase,
    getIntensityDistribution,
    assessRecoveryRisk,
    getVolumeMultiplier,
    getWarmUp,
    getCoolDown,
    getLimiterEmphasis,
  };
});
