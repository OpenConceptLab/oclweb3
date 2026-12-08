import React from 'react';
import {
  Cancel as FailedIcon,
  CheckCircle as SuccessIcon,
  HourglassFull as PendingIcon,
  Replay as RetryIcon,
  PanTool as RevokedIcon,
  Timer as ReceivedIcon,
} from '@mui/icons-material';
import { CircularProgress } from '@mui/material';
import { filter, get, includes, map, some, toLower } from 'lodash';

const COLORS = {
  failure: 'error', success: 'primary', pending: 'warning', retry: 'warning', started: 'success',
  revoked: 'default', received: 'warning'
};

const getIcon = (status, rest) => {
  if(!status)
    return;

  const state = status.toLowerCase();
  const color = COLORS[state];
  const width = get(rest, 'width', '20px');
  const height = get(rest, 'height', '20px');

  if(state === 'failure')
    return <FailedIcon sx={{color: color}} {...rest} />;
  if(state === 'success')
    return <SuccessIcon sx={{color: color}} {...rest} />;
  if(state === 'pending')
    return <PendingIcon sx={{color: color}} {...rest} />;
  if(state === 'retry')
    return <RetryIcon sx={{color: color}} {...rest} />;
  if(state === 'started')
    return <CircularProgress sx={{color: 'primary.main', width: width, height: height}}  {...rest} />;
  if(state === 'revoked')
    return <RevokedIcon sx={{color: color}} {...rest} />;
  if(state === 'received')
    return <ReceivedIcon sx={{color: color}} {...rest} />;
}


export const getTaskIconDetails = (status, rest) => {
  const icon = getIcon(status, rest);
  return {
    icon: icon,
    status: status,
    color: COLORS[status.toLowerCase()]
  }
}

// An import's outcomes, in the order they show: the rows it imported or left as they were, then the rows it left out
const RESULTS = ['created', 'updated', 'deleted', 'unchanged', 'exists']
const LEFT_OUT_RESULTS = ['invalid', 'failed', 'not_found', 'permission_denied']

export const getImportCounts = summary => filter(
  map([...RESULTS, ...LEFT_OUT_RESULTS], id => ({id, number: get(summary, id) || 0, isLeftOut: includes(LEFT_OUT_RESULTS, id)})),
  'number'
)

export const isImportMatch = (task, input) => some(
  [task.file_name, task.task, task.state], value => includes(toLower(value), toLower(input)))
