/**
 * billingService.js — Frontend service for billing and subscription endpoints.
 * Components must not import apiClient directly — always go through this service.
 * Note: baseURL in api.js already includes /api — paths here must not repeat it.
 */
import apiClient from './api.js';

/**
 * Returns the current tenant's trial status.
 * Response shape: { active: boolean, daysRemaining: number, expired: boolean }
 */
export const getTrialStatus = () => apiClient.get('/billing/trial-status');

/**
 * Returns the current tenant's subscription plan details.
 * Response shape: { plans: array, currentPlan: string }
 */
export const getPlanDetails = () => apiClient.get('/billing/plans');
