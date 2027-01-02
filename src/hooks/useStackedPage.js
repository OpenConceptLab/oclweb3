import useMediaQuery from '@mui/material/useMediaQuery';

// Below 900px the home page's and a profile's columns don't fit side by side. They stack, and the page scrolls.
// minWidth 0: a long unbroken name inside shortens or wraps, rather than widen the page past the screen
export const STACKED_PAGE_STYLE = {height: 'calc(var(--app-height) - 95px)', overflow: 'auto', minWidth: 0}
export const STACKED_COLUMN_STYLE = {width: '100%', minWidth: 0, maxWidth: '100%', height: 'auto'}

const useStackedPage = () => useMediaQuery(theme => theme.breakpoints.down('md'), {noSsr: true}) // eslint-disable-line spellcheck/spell-checker

export default useStackedPage
