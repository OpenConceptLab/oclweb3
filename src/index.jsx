import React from 'react';
import { createRoot } from 'react-dom/client';
import Fade from '@mui/material/Fade';
import { LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterMoment } from '@mui/x-date-pickers/AdapterMoment';
import { BrowserRouter, useHistory } from 'react-router-dom';
import { ThemeProvider, StyledEngineProvider, createTheme } from '@mui/material/styles';
import App from './components/app/App';
import LayoutContext from './components/app/LayoutContext';
import './index.scss';
import { COLORS, WHITE } from './common/colors';
import { buttonFocus } from './common/buttonFocus';
import './i18n/config';
import { setAppHistory, handleLinkClick, keepLinkClickBubbling, openOnlyAddresses, legacyHashRoute, redirectLegacyHashRoute } from './common/history';
import { takeSigninToResume } from './common/ssoSession';
import { isLoggedIn, getLoginURL } from './common/utils';

const theme = createTheme();
const buttonFocusComponents = buttonFocus({ inner: WHITE, outer: COLORS.primary['30'] })
const v5Theme = createTheme(theme, {
  palette: {
    ...COLORS,
    success: {
      ...COLORS.primary
    },
    info: {
      ...COLORS.secondary
    },
    surface: {
      ...COLORS.surface
    },
    neutral: {
      ...COLORS.neutral
    },
    "default": {
      light: COLORS.secondary['40']
    },
  },
  components: {
    MuiTooltip: {
      defaultProps: {
        arrow: true,
        leaveDelay: 300,
        slots: {
          transition: Fade,
        },
        slotProps: {
          transition: { timeout: 300 },
        }
      }
    },
    MuiTextField: {
      defaultProps: {
        size: 'small'
      },
      styleOverrides: {
        root: {
          background: COLORS.primary.contrastText,
        },
      },
    },
    MuiListItemIcon: {
      styleOverrides: {
        root: {
          color: COLORS.surface.contrastText
        }
      }
    },
    MuiMenuItem: {
      styleOverrides: {
        root: {
          // A locked item with the focus (NoticeLocks' LOCKABLE_LIST) gets the others' highlight, through its own opacity
          '&.Mui-disabled:focus-visible': {
            backgroundColor: theme.alpha(theme.palette.text.primary, theme.palette.action.focusOpacity / theme.palette.action.disabledOpacity)
          }
        }
      }
    },
    MuiTab: {
      styleOverrides: {
        root: {
          color: COLORS.surface.contrastText
        }
      }
    },
    MuiButton: {
      ...buttonFocusComponents.MuiButton,
      variants: [
        {
          props: { variant: "contained", color: COLORS.surface.n96 },
          style: {
            color: theme.palette.getContrastText(COLORS.surface.n96)
          }
        },
        {
          props: { variant: "outlined", color: COLORS.surface.n96 },
          style: {
            color: theme.palette.text.primary,
            borderColor:
                    theme.palette.mode === "light"
                    ? "rgba(0, 0, 0, 0.23)"
                    : "rgba(255, 255, 255, 0.23)",
            "&.Mui-disabled": {
              border: `1px solid ${theme.palette.action.disabledBackground}`
            },
            "&:hover": {
              borderColor:
                      theme.palette.mode === "light"
                      ? "rgba(0, 0, 0, 0.23)"
                      : "rgba(255, 255, 255, 0.23)",
              backgroundColor: theme.alpha(theme.palette.text.primary, theme.palette.action.hoverOpacity)
            }
          }
        },
        {
          props: { color: COLORS.surface.contrastText, variant: "text" },
          style: {
            color: theme.palette.text.primary,
            "&:hover": {
              backgroundColor: theme.alpha(theme.palette.text.primary, theme.palette.action.hoverOpacity)
            }
          }
        },
        {
          props: { variant: "contained", color: "default" },
          style: {
            backgroundColor: COLORS.surface.n96,
            color: theme.palette.getContrastText(COLORS.surface.n96),
            "&:hover": {
              backgroundColor: COLORS.surface.n96
            }
          }
        }
      ]
    },
    MuiButtonGroup: buttonFocusComponents.MuiButtonGroup
  }
})


const HistoryBridge = () => {
  setAppHistory(useHistory())
  return null
}

const legacyRoute = legacyHashRoute()
if(legacyRoute)
  window.history.replaceState(null, '', legacyRoute)

// First, and before any component can stop it
;['click', 'auxclick'].forEach(type => window.addEventListener(type, openOnlyAddresses, true)) // eslint-disable-line spellcheck/spell-checker
window.addEventListener('click', keepLinkClickBubbling, true)
document.addEventListener('click', handleLinkClick)
window.addEventListener('hashchange', redirectLegacyHashRoute)

const renderApp = () => createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <HistoryBridge />
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={v5Theme}>
        <LocalizationProvider dateAdapter={AdapterMoment}>
          <LayoutContext subPages ={(<App />)} />
        </LocalizationProvider>
      </ThemeProvider>
    </StyledEngineProvider>
  </BrowserRouter>
);

// Back from Keycloak's logout after a forced sign-out: sign in again, then return to the page the user was on.
const signinToResume = () => {
  try {
    return isLoggedIn() ? null : takeSigninToResume(window.location)
  } catch {
    return null
  }
}

const returnTo = signinToResume()
if(returnTo)
  getLoginURL(returnTo).then(url => { window.location.replace(url) }).catch(renderApp)
else
  renderApp()
