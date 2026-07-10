// Tests for the delete-campaign confirmation flow (AUDIT-MEDIO-01).
// Before this fix, clicking the trash icon called campaignService.deleteCampaign()
// immediately with no confirmation step. These tests lock in the ConfirmModal gate,
// mirroring the pattern already covered for Workflows.jsx.
import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

// ---------------------------------------------------------------------------
// Module mocks — declared before the component import so Vitest can hoist them.
// ---------------------------------------------------------------------------

const mockGetCampaigns = vi.fn();
const mockDeleteCampaign = vi.fn();

vi.mock('../../services/campaignService', () => {
  const campaignServiceMock = {
    getCampaigns: (...args) => mockGetCampaigns(...args),
    deleteCampaign: (...args) => mockDeleteCampaign(...args),
    sendCampaign: vi.fn(),
    getCampaignStats: vi.fn(),
  };
  return { campaignService: campaignServiceMock, default: campaignServiceMock };
});

vi.mock('../../services/socketService', () => ({
  socketService: {
    // Campaigns.jsx bails out of the block-rate-alert subscription when
    // connect() returns a falsy value, so no further socket mocking is needed.
    connect: vi.fn(() => null),
  },
}));

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
vi.mock('../../hooks/useToast', () => ({
  useToast: () => ({
    toast: { success: mockToastSuccess, error: mockToastError },
  }),
}));

// ---------------------------------------------------------------------------
// Component import — placed after vi.mock calls so mocks are in effect
// ---------------------------------------------------------------------------
import Campaigns from './Campaigns';

const SAMPLE_CAMPAIGN = {
  id: 'campaign-1',
  name: 'Promo Julio',
  message: 'Aprovecha nuestro descuento de julio',
  status: 'draft',
  hourlyRateLimit: 500,
  recipientCount: 120,
};

describe('Campaigns — delete confirmation', () => {
  beforeEach(() => {
    mockGetCampaigns.mockReset();
    mockDeleteCampaign.mockReset();
    mockToastSuccess.mockReset();
    mockToastError.mockReset();
    mockGetCampaigns.mockResolvedValue([SAMPLE_CAMPAIGN]);
    mockDeleteCampaign.mockResolvedValue({});
  });

  test('clicking the trash icon opens ConfirmModal without deleting the campaign', async () => {
    render(<Campaigns />);

    await waitFor(() => screen.getByText('Promo Julio'));

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar campaña' }));

    // The confirmation dialog appears...
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Eliminar campaña')).toBeInTheDocument();
    // ...and the service is NOT called until the user confirms.
    expect(mockDeleteCampaign).not.toHaveBeenCalled();
    expect(screen.getByText('Promo Julio')).toBeInTheDocument();
  });

  test('confirming the modal calls deleteCampaign and removes the row', async () => {
    render(<Campaigns />);

    await waitFor(() => screen.getByText('Promo Julio'));

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar campaña' }));
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => {
      expect(mockDeleteCampaign).toHaveBeenCalledWith('campaign-1');
    });
    await waitFor(() => {
      expect(screen.queryByText('Promo Julio')).not.toBeInTheDocument();
    });
  });

  test('cancelling the modal keeps the campaign and never calls the service', async () => {
    render(<Campaigns />);

    await waitFor(() => screen.getByText('Promo Julio'));

    fireEvent.click(screen.getByRole('button', { name: 'Eliminar campaña' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockDeleteCampaign).not.toHaveBeenCalled();
    expect(screen.getByText('Promo Julio')).toBeInTheDocument();
  });
});
