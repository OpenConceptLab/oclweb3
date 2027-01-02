/*eslint no-process-env: 0*/
import ReactGA from 'react-ga4';
import { startCase } from 'lodash';
import { OCL_CLIENT } from '../common/constants';

const SIGNUP_FLOW_PENDING_KEY = 'signup_flow_pending';

const gaId = () => window.GA_ACCOUNT_ID || process.env.GA_ACCOUNT_ID;
const enabled = () => Boolean(gaId() && gaId() !== 'UA-000000-01');

let initialized = false;
const initialize = () => {
  /*eslint no-undef: 0*/
  if(initialized || !enabled())
    return;

  // react-ga4 only applies options on the first initialize call.
  // eslint-disable-next-line spellcheck/spell-checker
  ReactGA.initialize(gaId(), { gtagOptions: { send_page_view: false } });
  initialized = true;
};

const GAService = {
  recordPageView() {
    initialize();
    if(!enabled())
      return;

    ReactGA.send({ hitType: 'pageview', page: window.location.pathname });
  },

  recordUpsertEvent(category, edit, resource) {
    const actionPrefix = edit ? 'update' : 'create';
    resource = resource || category.replaceAll(' ', '_').toLowerCase();
    const action = `${actionPrefix}_${resource}`;
    const label = `${startCase(actionPrefix)} ${startCase(resource)}`;
    this.recordEvent(action, { event_category: category, event_label: label });
  },

  recordActionEvent(category, action, label, params = {}) {
    this.recordEvent(action, { event_category: category, event_label: label || startCase(action), ...params });
  },

  // A click on a step offered to someone with nothing there yet
  recordFirstStep(step, place) {
    this.recordActionEvent('First Steps', 'first_step_click', `${startCase(place)} ${startCase(step)}`, { step, place });
  },

  recordDisplayEvent(resource, display) {
    this.recordActionEvent('Search Display', `display_${display}`, `${startCase(resource || 'resource')} ${startCase(display)}`, { resource, display });
  },

  recordSortEvent(resource, orderBy, order) {
    this.recordActionEvent('Search Sort', 'sort_by', `${startCase(resource || 'resource')} ${orderBy || 'default'} ${order || ''}`.trim(), { resource, order_by: orderBy, order });
  },

  recordSignupStart() {
    sessionStorage.setItem(SIGNUP_FLOW_PENDING_KEY, '1');
    this.recordEvent('signup_start', { event_category: 'auth', event_label: 'signup_start' });
  },

  clearSignupFlow() {
    sessionStorage.removeItem(SIGNUP_FLOW_PENDING_KEY);
  },

  recordSignupComplete() {
    const pending = sessionStorage.getItem(SIGNUP_FLOW_PENDING_KEY) === '1';
    this.clearSignupFlow();
    if(pending)
      this.recordEvent('signup_complete', { event_category: 'auth', event_label: 'signup_complete' });
  },

  // The email-verification link finishes sign-up in a tab that never called recordSignupStart.
  recordSignupVerified() {
    this.clearSignupFlow();
    this.recordEvent('signup_complete', { event_category: 'auth', event_label: 'signup_complete', completed_via: 'email_link' });
  },

  recordEvent(name, params) {
    initialize();
    if(!enabled())
      return;

    ReactGA.event(name, { client: OCL_CLIENT, ...params });
  },
};

export default GAService;
