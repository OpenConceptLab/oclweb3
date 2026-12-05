import React from 'react';
import isArray from 'lodash/isArray'
import isBoolean from 'lodash/isBoolean'
import isEmpty from 'lodash/isEmpty'
import isObject from 'lodash/isObject'
import some from 'lodash/some'
import ReadMore from './ReadMore'

// Two lines of a table cell
const CLOSED_HEIGHT = 41

const listToText = list => {
  const values = list.map(String)
  return values.join(some(values, value => value.includes(',')) ? '; ' : ', ')
}

// A property or custom attribute value can be any JSON. A list of plain values shows as text, another list or an object
// as JSON: indented once it's open, and closed with its lines run on, so that two lines of it say something
const AttributeValue = ({ value }) => {
  if(!isObject(value))
    return isBoolean(value) ? value.toString() : value
  if(isEmpty(value))
    return '--'
  if(isArray(value) && !some(value, isObject)) {
    const text = listToText(value)
    return <ReadMore key={text} closedHeight={CLOSED_HEIGHT}><span style={{wordBreak: 'break-word'}}>{text}</span></ReadMore>
  }
  const text = JSON.stringify(value, undefined, 2)
  return (
    <ReadMore key={text} closedHeight={CLOSED_HEIGHT}>
      {
        isOpen => (
          <pre style={{margin: 0, fontSize: '0.875rem', whiteSpace: isOpen ? 'pre-wrap' : 'normal', wordBreak: 'break-word'}}>
            {text}
          </pre>
        )
      }
    </ReadMore>
  )
}

export default AttributeValue
