import { filter, get, includes, map, some, toLower } from 'lodash';

// An import's outcomes, in the order they show: the rows it imported or left as they were, then the rows it left out
const RESULTS = ['created', 'updated', 'deleted', 'unchanged', 'exists']
const LEFT_OUT_RESULTS = ['invalid', 'failed', 'not_found', 'permission_denied']

export const getImportCounts = summary => filter(
  map([...RESULTS, ...LEFT_OUT_RESULTS], id => ({id, number: get(summary, id) || 0, isLeftOut: includes(LEFT_OUT_RESULTS, id)})),
  'number'
)

export const isImportMatch = (task, input) => some(
  [task.file_name, task.task, task.state], value => includes(toLower(value), toLower(input)))
