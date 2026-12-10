import React from 'react'

// The narrowest a tab can be without cutting off its label. The fullWidth variant wraps a label between
// words, but cuts off a word wider than its tab, and never makes a tab narrower than its min-width.
const getTabMinWidth = tab => {
  const style = window.getComputedStyle(tab)
  const range = document.createRange()
  const texts = document.createTreeWalker(tab, window.NodeFilter.SHOW_TEXT)
  let longestWord = 0
  while(texts.nextNode()) {
    for(const word of texts.currentNode.textContent.matchAll(/\S+/g)) {
      range.setStart(texts.currentNode, word.index)
      range.setEnd(texts.currentNode, word.index + word[0].length)
      longestWord = Math.max(longestWord, range.getBoundingClientRect().width)
    }
  }
  return Math.max(parseFloat(style.minWidth) || 0, longestWord + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight))
}

// fullWidth gives every tab an equal share of the strip
export const tabsFit = (stripWidth, tabMinWidths) => tabMinWidths.every(minWidth => minWidth <= stripWidth / tabMinWidths.length)

// Whether the tab strip inside the element can share its width equally among its tabs without cutting off a label.
// It's measured the same way whichever variant the strip shows, so switching to scrollable can't flip it back.
const useTabsFit = tabs => {
  const [element, setElement] = React.useState(null)
  const [fit, setFit] = React.useState(true)
  React.useLayoutEffect(() => {
    const strip = element?.querySelector('.MuiTabs-root')
    if(!strip)
      return undefined
    let live = true
    const update = () => live && setFit(tabsFit(strip.clientWidth, [...strip.querySelectorAll('.MuiTab-root')].map(getTabMinWidth)))
    update()
    const observer = new window.ResizeObserver(update)
    observer.observe(strip)
    // the labels' web font can arrive after the first measure
    document.fonts?.ready.then(update)
    return () => {
      live = false
      observer.disconnect()
    }
  }, [element, tabs])
  return [setElement, fit]
}

export default useTabsFit
