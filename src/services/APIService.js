/*eslint no-process-env: 0*/
import axios from 'axios';
import {get, pick, isPlainObject, isString, defaults } from 'lodash';
import { currentUserToken, getAPIURL, renewOrSignOut } from '../common/utils';
import { OCL_CLIENT_HEADERS } from '../common/constants';

const APIServiceProvider = {};

// Config keys request() passes on to axios; none of them changes where a request goes or which adapter runs.
const REQUEST_CONFIG_KEYS = ['timeout', 'responseType', 'onUploadProgress', 'onDownloadProgress', 'cancelToken', 'signal'];
const refusal = () => new Error('Refused a request outside the OCL API');

const originOf = url => {
  try {
    return new URL(url, document.baseURI).origin;
  } catch {
    return null;
  }
};

// True only when `url` is on the OCL API's own origin: the server set for the app, or the one chosen in it.
const isAPIOrigin = url => {
  const apiOrigin = originOf(getAPIURL());
  return Boolean(apiOrigin) && originOf(url) === apiOrigin;
};

// The other servers a token goes to: analytics, which the usage pages read, and the OCL AI Assistant, which writes
// change comments. They're only ever set for the app, as full addresses: one that isn't set, or can't be read, is none.
const getAppServers = () => [
  /* eslint-disable no-undef */
  window.ANALYTICS_API || process.env.ANALYTICS_API,
  window.AI_ASSISTANT_API_URL || process.env.AI_ASSISTANT_API_URL,
  /* eslint-enable no-undef */
];
const isAppServerOrigin = url => getAppServers().some(server => (
  isString(server) && /^https?:\/\/[^/\\?#\s]/i.test(server) && Boolean(originOf(server)) && originOf(url) === originOf(server)
));

// A path starting with exactly one '/' (not '//' and not '/\\').
const hasControlChar = url => /[^\x20-\x7e\x80-\uffff]/.test(url);
const resolvesToDoubleSlash = url => {
  try {
    return new URL(url, 'https://base.invalid').pathname.startsWith('//');
  } catch {
    return true;
  }
};
const isSinglePath = url => (
  isString(url) && /^\/(?![/\\])/.test(url) && !hasControlChar(url) && !resolvesToDoubleSlash(url)
);
const isAbsoluteURL = url => isString(url) && !hasControlChar(url) && /^[a-z][a-z0-9+.-]*:\/\//i.test(url);

// Runs inside axios, after it has merged the default, method and request headers and applied
// baseURL, so it sees exactly what would be sent. A request carrying a token is only sent to the
// OCL API's origin, or one of the app's other servers'. Other requests (no token) pass through.
const guardedAdapter = config => {
  const url = axios.getUri(config);
  const hasToken = Object.keys(config.headers || {}).some(
    key => key.toLowerCase() === 'authorization' && config.headers[key]
  );
  if(!hasToken || isAPIOrigin(url))
    return axios.getAdapter(axios.defaults.adapter, config)(config);
  // They answer directly, so a redirect isn't followed: the token stays with that server.
  if(isAppServerOrigin(url)) {
    const data = ['get', 'head'].includes(config.method) ? undefined : config.data; // fetch takes none with these
    // The browser names itself, as in its other requests: a name of axios's own is one more header for the server to allow.
    const headers = {...config.headers, 'User-Agent': false};
    return axios.getAdapter('fetch', config)({...config, data, headers, fetchOptions: {redirect: 'error'}});
  }
  return Promise.reject(refusal());
};

// An id as one part of a path, so it can't lead to another one. An id that's already encoded isn't encoded twice.
const toPathPart = id => {
  try {
    return encodeURIComponent(decodeURIComponent(id));
  } catch {
    return encodeURIComponent(id);
  }
};
// A browser reads a backslash in a path as a slash.
const escapeBackslashes = path => `${path}`.replaceAll('\\', '%5C');

const RESOURCES = [
  { name: 'concepts', relations: [] },
  { name: 'mappings', relations: [] },
  { name: 'orgs', relations: ['pins', 'sources', 'collections'] },
  { name: 'sources', relations: ['concepts', 'mappings'] },
  { name: 'collections', relations: ['concepts', 'mappings'] },
  { name: 'users', relations: ['login', 'signup', 'verify', 'password', 'pins', 'collections', 'sources', 'orgs'] },
  { name: 'user', relations: ['orgs'] },
  { name: 'feedback', relations: [] },
  { name: 'version', relations: [] },
  { name: 'locales', relations: [] },
  { name: 'toggles', relations: [] },
  { name: 'new', relations: [] },
];

class APIService {
  constructor(name, id, relations) {
    const apiURL = getAPIURL();
    if (name === 'empty') this.URL = `${apiURL}/`;
    else this.URL = `${apiURL}/${name}/`;
    this.headers = {
      'Content-Type': 'application/json',
      Accept: '*/*'
    };

    if (id)
      this.addId(id);
    if (relations) {
      relations.forEach(relation => {
        this[relation] = relationId => {
          this.URL += `${relation}/`;
          if(relationId)
            this.addId(relationId);
          return this;
        };
      });
    }
  }

  // One or two dots would be a step in the path, and not a part of it, however they're encoded.
  addId(id) {
    const part = toPathPart(id);
    if(part === '.' || part === '..')
      this.refused = true;
    this.URL += `${part}/`;
  }

  appendToUrl(s) {
    this.URL += escapeBackslashes(s);
    return this;
  }

  overrideURL(url) {
    // Never throws: a refused value is remembered, and fails when the request is sent.
    if(isSinglePath(url)) {
      this.URL = `${getAPIURL()}${escapeBackslashes(url)}`;
    } else if(isAbsoluteURL(url) && isAPIOrigin(url)) {
      this.URL = url;
    } else {
      this.URL = '';
      this.refused = true;
    }
    return this;
  }

  head(token, headers = {}, query, raw=false) {
    return this.sendRequest('HEAD', null, token, headers, query, raw);
  }

  get(token, headers = {}, query, raw=false) {
    return this.sendRequest('GET', null, token, headers, query, raw);
  }

  // As get(), raw, for a page that has its own words for what a visitor may not see: signed out, a 401 is the API's refusal
  // and comes back as the answer. With a token it may only have expired, so it's handled as get() does.
  getAsVisitor(query) {
    if(currentUserToken())
      return this.get(null, null, query, true);
    return this.send(this.getRequest('GET', null, null, {}, query)).catch(error => error);
  }

  post(data, token, headers = {}, query, raw=false) {
    return this.sendRequest('POST', data, token, headers, query, raw);
  }

  put(data, token, headers = {}, query, raw=false) {
    return this.sendRequest('PUT', data, token, headers, query, raw);
  }

  patch(data, token, headers = {}, query, raw=false) {
    return this.sendRequest('PATCH', data, token, headers, query, raw);
  }

  delete(data, token, headers = {}, query, raw=false) {
    return this.sendRequest('DELETE', data, token, headers, query, raw);
  }

  send(request) {
    return this.refused ? Promise.reject(refusal()) : axios(request);
  }

  // A refused request fails as one that never reached the server does.
  sendRequest(method, data, token, headers, query, raw=false) {
    const request = this.getRequest(method, data, token, headers, query);
    return this.send(request)
      .then(response => response || null)
      .catch(error => {
        if(error?.response?.status === 401) {
          renewOrSignOut()
        } else {
          if(raw)
            return error;

          return error.response ? error.response.data : error.message;
        }

      });
  }

  getRequest(method, data, token, headers, query) {
    return {
      url: this.URL,
      method,
      headers: headers === false ? {} : this.getHeaders(token, headers),
      params: this.getQueryParams(query),
      data,
      adapter: guardedAdapter,
    };
  }

  request(method, data, token, config) {
    let headers = {};
    let query = {};
    if (isPlainObject(config)) {
      headers = get(config, 'headers', {});
      query = get(config, 'query', {});
    }
    let request = this.getRequest(method, data, token, headers, query);
    request = {...request, ...pick(config, REQUEST_CONFIG_KEYS)};
    return this.send(request);
  };

  getHeaders(token, headers) {
    token = token || (token !== false ? currentUserToken() : token);
    const obj = defaults(headers, this.headers);
    if (token) obj['Authorization'] = `Token ${token}`;
    obj['INCLUDESEARCHLATEST'] = true
    return {...obj, ...OCL_CLIENT_HEADERS};
  }

  getQueryParams(query) {
    if (isPlainObject(query)) {
      return query;
    }
    if (isString(query)) {
      const questionMarkSplit = query.split('?');
      if (questionMarkSplit.length === 2) {
        const params = {};
        const ampersandSplit = questionMarkSplit[1].split('&');
        ampersandSplit.forEach(param => {
          const paramSplit = param.split('=');
          params[paramSplit[0]] = get(paramSplit, '[1]', true);
        });
        return params;
      }
    }
    return {};
  }
}

RESOURCES.forEach(resource => {
  APIServiceProvider[resource.name] = (id, query) => new APIService(resource.name, id, resource.relations, query);
});

export default APIServiceProvider;
