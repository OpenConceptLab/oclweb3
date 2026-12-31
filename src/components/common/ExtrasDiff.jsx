import React from 'react';
import ReactDiffViewer from 'react-diff-viewer';
import { TableRow, TableCell } from '@mui/material';
import {
  keys, startCase, map, compact, uniq, get, isEmpty, isObject, isEqual, isBoolean, isString, every, some, isNumber, isArray
} from 'lodash';
import AttributeValue, { listToText } from './AttributeValue'

const diffStyle = {
  variables: {
    light: {
      wordRemovedBackground: '#ffe294',
      removedBackground: '#fffbdd',
      addedBackground: '#fffbdd',
      wordAddedBackground: '#ffe294'
    }
  }
}


const readsAlike = (lhs, rhs) => String(lhs).replace(/\s+/g, ' ').trim() === String(rhs).replace(/\s+/g, ' ').trim()

const ExtrasDiff = ({lhs, rhs}) => {
  const lhsKeys = keys(lhs)
  const rhsKeys = keys(rhs)
  const iteratorKeys = uniq(compact([...lhsKeys, ...rhsKeys]))

  const formatValue = value => {
    if(isBoolean(value) || isNumber(value))
      return value.toString()
    if(isObject(value)) {
      // a list of strings or of numbers without a comma or semicolon in them reads as text, any other as JSON, so that
      // a change of kind, or of where a value ends, shows
      const text = isArray(value) && (every(value, isString) || every(value, isNumber)) &&
        !some(value, item => /[,;]/.test(item)) && listToText(value)
      return text || JSON.stringify(value, undefined, 2).trim();
    }

    if(isEmpty(value))
      return value

    return value.toString().trim()
  }

  return (
    <React.Fragment>
      {
        map(iteratorKeys, (key, index) => {
          const rawLHSValue = get(lhs, key)
          const rawRHSValue = get(rhs, key)
          const hasDiff = !isEqual(rawLHSValue, rawRHSValue)
          let lhsValue = formatValue(rawLHSValue)
          let rhsValue = formatValue(rawRHSValue)
          // two different values that read alike, spaces aside, show as JSON, which tells them apart
          if(hasDiff && readsAlike(lhsValue, rhsValue)) {
            lhsValue = JSON.stringify(rawLHSValue, undefined, 2)
            rhsValue = JSON.stringify(rawRHSValue, undefined, 2)
          }
          return (
            <TableRow key={index} colSpan="12" style={{borderLeft: '10px solid lightgray'}}>
              <TableCell colSpan='2' style={{width: '10%', fontWeight: 'bold', verticalAlign: 'top'}}>
                {startCase(key)}
              </TableCell>
              {
                hasDiff ?
                <TableCell colSpan='10' style={{width: '90%'}} className='diff-row'>
                  <ReactDiffViewer
                    styles={diffStyle}
                    oldValue={lhsValue}
                    newValue={rhsValue}
                    showDiffOnly={false}
                    splitView
                    hideLineNumbers
                    compareMethod='diffLines'
                  />
                </TableCell> :
                <React.Fragment>
                  <TableCell colSpan='5' style={{width: '45%'}}>
                    <AttributeValue value={rawLHSValue} />
                  </TableCell>
                  <TableCell colSpan='5' style={{width: '45%'}}>
                    <AttributeValue value={rawRHSValue} />
                  </TableCell>
                </React.Fragment>
              }
            </TableRow>
          )
        })
      }
    </React.Fragment>
  );
}

export default ExtrasDiff;
