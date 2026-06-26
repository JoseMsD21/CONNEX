/**
 * AiUsagePanel.jsx — Displays the active AI model, subscription plan badge,
 * token usage progress bar, and trial/upgrade CTAs.
 *
 * Props:
 *   config  — from useAiConfig(): { provider, modelName, isEnabled, monthlyTokenLimit }
 *   usage   — from useAiConfig(): { tokensUsed, monthlyTokenLimit, percentage }
 */
import React, { useState, useEffect } from 'react';
import { Brain, TrendingUp, AlertTriangle, Loader, ArrowUpRight } from 'lucide-react';
import { getTrialStatus } from '../../services/billingService';

// ─── Constants ────────────────────────────────────────────────────────────────

const TOKEN_WARNING_THRESHOLD   = 75;
const TOKEN_CRITICAL_THRESHOLD  = 90;

const PLAN_BADGE_STYLES = {
  trial:      'bg-amber-900/40 text-amber-300 border border-amber-700',
  free:       'bg-slate-700 text-slate-300 border border-slate-600',
  pro:        'bg-indigo-900/40 text-indigo-300 border border-indigo-700',
  business:   'bg-violet-900/40 text-violet-300 border border-violet-700',
  enterprise: 'bg-emerald-900/40 text-emerald-300 border border-emerald-700',
};

const PLAN_DISPLAY_NAMES = {
  trial:      'Trial',
  free:       'Free',
  pro:        'Pro',
  business:   'Business',
  enterprise: 'Enterprise',
};

const UPGRADE_ELIGIBLE_PLANS = new Set(['trial', 'free']);

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Resolves the bar fill color class based on usage percentage.
 * Critical (>= 90%) → red, warning (>= 75%) → amber, normal → indigo.
 */
function resolveBarColorClass(percentage) {
  if (percentage >= TOKEN_CRITICAL_THRESHOLD) return 'bg-red-500';
  if (percentage >= TOKEN_WARNING_THRESHOLD)  return 'bg-amber-500';
  return 'bg-indigo-500';
}

/**
 * Infers the plan name from trial status and the config object.
 * Falls back to 'free' when no plan information is available.
 */
function resolvePlanName(trialStatus) {
  if (!trialStatus) return 'free';
  if (trialStatus.active && !trialStatus.expired) return 'trial';
  return 'free';
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PlanBadge({ plan }) {
  const badgeClass = PLAN_BADGE_STYLES[plan] || PLAN_BADGE_STYLES.free;
  const displayName = PLAN_DISPLAY_NAMES[plan] || plan;
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${badgeClass}`}>
      {displayName}
    </span>
  );
}

function TokenBar({ percentage, tokensUsed, monthlyTokenLimit }) {
  const barColorClass = resolveBarColorClass(percentage);
  const clampedPercentage = Math.min(percentage, 100);

  return (
    <div className="mt-3">
      <div className="flex justify-between text-xs text-slate-500 mb-1">
        <span>Tokens usados este mes</span>
        <span>
          {(tokensUsed || 0).toLocaleString()} / {(monthlyTokenLimit || 0).toLocaleString()}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-700">
        <div
          className={`h-1.5 rounded-full transition-all duration-500 ${barColorClass}`}
          style={{ width: `${clampedPercentage}%` }}
          role="progressbar"
          aria-valuenow={clampedPercentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${clampedPercentage}% del límite de tokens utilizado`}
        />
      </div>
      <p className="text-xs text-slate-500 mt-1">{clampedPercentage}% del límite mensual</p>
    </div>
  );
}

function TokenWarningBanner({ percentage }) {
  if (percentage >= TOKEN_CRITICAL_THRESHOLD) {
    return (
      <div className="flex items-start gap-2 mt-3 p-2.5 rounded-lg bg-red-900/20 border border-red-700/50">
        <AlertTriangle size={14} className="text-red-400 shrink-0 mt-0.5" />
        <p className="text-red-300 text-xs">
          Estás al {percentage}% de tu límite mensual de tokens. Considera actualizar tu plan para evitar interrupciones.
        </p>
      </div>
    );
  }
  if (percentage >= TOKEN_WARNING_THRESHOLD) {
    return (
      <div className="flex items-start gap-2 mt-3 p-2.5 rounded-lg bg-amber-900/20 border border-amber-700/50">
        <AlertTriangle size={14} className="text-amber-400 shrink-0 mt-0.5" />
        <p className="text-amber-300 text-xs">
          Has utilizado el {percentage}% de tu límite mensual. Monitorea el uso para evitar alcanzar el tope.
        </p>
      </div>
    );
  }
  return null;
}

function UpgradeCTA({ plan, trialDaysRemaining }) {
  const showCTA = UPGRADE_ELIGIBLE_PLANS.has(plan);
  if (!showCTA) return null;

  return (
    <div className="mt-4 p-3 rounded-lg bg-indigo-900/20 border border-indigo-700/40">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-indigo-300 text-sm font-medium">
            {plan === 'trial' && trialDaysRemaining > 0
              ? `Trial: ${trialDaysRemaining} días restantes`
              : 'Plan gratuito activo'}
          </p>
          <p className="text-slate-400 text-xs mt-0.5">
            Actualiza tu plan para acceder a modelos más potentes y mayor límite de tokens.
          </p>
        </div>
        <a
          href="/precios"
          className="shrink-0 flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold transition"
        >
          Ver planes
          <ArrowUpRight size={12} />
        </a>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function AiUsagePanel({ config, usage }) {
  const [trialStatus, setTrialStatus]       = useState(null);
  const [trialLoading, setTrialLoading]     = useState(true);

  // Load trial status independently — failures should not break the parent panel
  useEffect(() => {
    let cancelled = false;
    const loadTrialStatus = async () => {
      try {
        const res = await getTrialStatus();
        if (!cancelled) setTrialStatus(res?.data || res || null);
      } catch (_err) {
        // Billing endpoint may not exist in all environments — silently degrade
        if (!cancelled) setTrialStatus(null);
      } finally {
        if (!cancelled) setTrialLoading(false);
      }
    };
    loadTrialStatus();
    return () => { cancelled = true; };
  }, []);

  const plan              = resolvePlanName(trialStatus);
  const tokensUsed        = usage?.tokensUsed        ?? 0;
  const monthlyTokenLimit = usage?.monthlyTokenLimit ?? config?.monthlyTokenLimit ?? 100000;
  const percentage        = usage?.percentage
    ? Math.round(usage.percentage)
    : Math.min(100, Math.round((tokensUsed / (monthlyTokenLimit || 1)) * 100));

  const providerLabel  = config?.provider   || '—';
  const modelLabel     = config?.modelName  || '—';
  const trialDays      = trialStatus?.daysRemaining ?? 0;

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-800/50 p-4">
      {/* Header row: title + plan badge */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <TrendingUp size={15} className="text-indigo-400" />
          <span className="text-sm font-medium text-slate-200">Modelo activo</span>
        </div>
        {trialLoading
          ? <Loader size={12} className="animate-spin text-slate-500" />
          : <PlanBadge plan={plan} />
        }
      </div>

      {/* Provider and model name */}
      <p className="text-slate-400 text-sm">
        {providerLabel}
        {modelLabel && modelLabel !== '—' && (
          <> &middot; <span className="text-slate-300">{modelLabel}</span></>
        )}
      </p>

      {/* Token usage bar */}
      <TokenBar
        percentage={percentage}
        tokensUsed={tokensUsed}
        monthlyTokenLimit={monthlyTokenLimit}
      />

      {/* Warning banner when usage is high */}
      <TokenWarningBanner percentage={percentage} />

      {/* Upgrade CTA for trial/free plans */}
      {!trialLoading && (
        <UpgradeCTA plan={plan} trialDaysRemaining={trialDays} />
      )}
    </div>
  );
}
