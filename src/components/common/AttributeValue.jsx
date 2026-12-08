import React from 'react';
import isArray from 'lodash/isArray'
import isBoolean from 'lodash/isBoolean'
import isEmpty from 'lodash/isEmpty'
import isObject from 'lodash/isObject'
import some from 'lodash/some'
import ReadMore from './ReadMore'

// Two lines of a table cell
const CLOSED_HEIGHT = 41

// A list of plain values as text, joined with a separator none of them has: its character followed by a visible
// space. null when there's no such separator, or a value is blank, which text wouldn't show
export const listToText = list => {
  const values = list.map(String)
  // a zero-width no-break space shows nothing, so it's left out
  const visible = values.map(value => value.replace(/\uFEFF/g, ''))
  const separator = [', ', '; '].find(each => !some(visible, value => new RegExp(`${each[0]}\\s`).test(value)))
  return separator && !some(values, value => !value.trim()) ? values.join(separator) : null
}

// JSON on one line, with a space after each comma and colon between its values
const toOneLine = value => {
  if(isArray(value))
    return `[${value.map(toOneLine).join(', ')}]`
  if(isObject(value))
    return `{${Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}: ${toOneLine(item)}`).join(', ')}}`
  return JSON.stringify(value)
}

// A property or custom attribute value can be any JSON. A list of plain values shows as text, another list or an object
// as JSON: indented once it's open, and on one line while it's closed, so that two lines of it say something
const AttributeValue = ({ value }) => {
  if(!isObject(value))
    return isBoolean(value) ? value.toString() : value
  if(isEmpty(value))
    return JSON.stringify(value)
  const listText = isArray(value) && !some(value, isObject) ? listToText(value) : null
  if(listText)
    return <ReadMore key={listText} closedHeight={CLOSED_HEIGHT}><span style={{whiteSpace: 'pre-wrap', wordBreak: 'break-word'}}>{listText}</span></ReadMore>
  const json = JSON.stringify(value, undefined, 2)
  return (
    <ReadMore key={json} closedHeight={CLOSED_HEIGHT}>
      {
        isOpen => (
          <pre style={{margin: 0, fontSize: '0.875rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word'}}>
            {isOpen ? json : toOneLine(value)}
          </pre>
        )
      }
    </ReadMore>
  )
}

export default AttributeValue
