import apiClient from './api';

// Fetches the tenant onboarding checklist from the backend.
//
// sendSuccess() in the backend spreads the data object at the top level:
//   { success, channelConnected, teamMemberInvited, quickReplyCreated, isComplete, timestamp }
//
// api.js interceptor returns response.data (the raw body), so we destructure
// the flags directly from the resolved value — no nested .data access.
const getOnboardingStatus = async () => {
  const body = await apiClient.get('/onboarding/status');
  return {
    channelConnected:  body.channelConnected  ?? false,
    teamMemberInvited: body.teamMemberInvited  ?? false,
    quickReplyCreated: body.quickReplyCreated  ?? false,
    isComplete:        body.isComplete         ?? false,
  };
};

const onboardingService = { getOnboardingStatus };
export default onboardingService;
