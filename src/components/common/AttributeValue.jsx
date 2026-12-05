import React from 'react';
import isArray from 'lodash/isArray'
import isBoolean from 'lodash/isBoolean'
import isEmpty from 'lodash/isEmpty'
import isObject from 'lodash/isObject'
import some from 'lodash/some'
import ReadMore from './ReadMore'

// Two lines of a table cell
const CLOSED_HEIGHT = 41

export const listToText = list => {
  const values = list.map(String)
  return values.join(some(values, value => value.includes(',')) ? '; ' : ', ')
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
  if(isArray(value) && !some(value, isObject)) {
    const text = listToText(value)
    return <ReadMore key={text} closedHeight={CLOSED_HEIGHT}><span style={{whiteSpace: 'pre-wrap', wordBreak: 'break-word'}}>{text}</span></ReadMore>
  }
  const text = JSON.stringify(value, undefined, 2)
  return (
    <ReadMore key={text} closedHeight={CLOSED_HEIGHT}>
      {
        isOpen => (
          <pre style={{margin: 0, fontSize: '0.875rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word'}}>
            {isOpen ? text : toOneLine(value)}
          </pre>
        )
      }
    </ReadMore>
  )
}

export default AttributeValue
