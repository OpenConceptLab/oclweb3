import React from 'react';
import { useTranslation } from 'react-i18next'
import { useHistory } from 'react-router-dom';
import Box from '@mui/material/Box';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import FilterListIcon from '@mui/icons-material/FilterList';
import AddIcon from '@mui/icons-material/PlaylistAddOutlined';
import RepeatIcon from '@mui/icons-material/Repeat';
import CloneIcon from '@mui/icons-material/ControlPointDuplicate';
import LockIcon from '@mui/icons-material/LockOutlined';
import TablePagination from '@mui/material/TablePagination';
import Skeleton from '@mui/material/Skeleton';
import { isNumber, isNaN, flatten, values, uniqBy, compact, pick, keys, omit } from 'lodash'
import SearchControls from './SearchControls';
import NoResults from './NoResults';
import TableResults from './TableResults';
import CardResults from './CardResults';
import ReferenceSourceGroupedResults, { getReferenceSourceGroups } from '../references/ReferenceSourceGroupedResults';
import AddToCollectionDialog from '../common/AddToCollectionDialog';
import CloneToSourceDialog from '../repos/CloneToSourceDialog';
import MappingIcon from '../mappings/MappingIcon';
import GAService from '../../services/GAService';
import { getSortConfig } from './sortConfig'
import { EXCLUDE_FILTER_KEY } from './ResultConstants'
import { resolveColumns } from './columns'
import { isLoggedIn, currentUserHasAccess } from '../../common/utils';
import { createSimilarRepoHref } from '../repos/utils';
import { MAX_SEARCH_RESULT_WINDOW } from '../../common/constants';
import { LockTooltip, useNoticeLocks } from '../common/NoticeLocks';

const ResultsToolbar = props => {
  const { t } = useTranslation()
  const { numSelected, title, titleInfo, onFiltersToggle, disabled, isFilterable, onDisplayChange, display, order, orderBy, onOrderByChange, sortConfig, noCardDisplay, toolbarControl, appliedFilters, availableFilterFields, openFilters, bulkActions, leftControls, displayOptions, resource, retiredFilterApplied, filtersAlwaysEnabled } = props;
  // Reference searches fetch no facets, so their filters can't be narrowed to facet fields.
  const countableFilters = (availableFilterFields && resource !== 'references') ? pick(appliedFilters, availableFilterFields) : appliedFilters
  // the filter panel's Retired control counts as a filter when it isn't at the page's default
  const filtersCount = (resource === 'references' ? flatten(values(countableFilters))?.length : flatten(values(countableFilters).map(v => values(omit(v, EXCLUDE_FILTER_KEY)))).length) + (retiredFilterApplied ? 1 : 0)
  return (
    <Toolbar
      sx={[{
        bgcolor: '#FFF',
        borderRadius: 0,
        pl: { sm: 1 },
        pr: { xs: 1, sm: 1 },
        borderBottom: (disabled || display === 'card') ? 'none': 1,
        borderBottomColor: 'surface.nv80',
        minHeight: '48px !important'
      }, numSelected > 0 && {
        bgcolor: (theme) =>
        theme.alpha(theme.palette.primary.main, theme.palette.action.activatedOpacity),
      }]}
    >
      {
        isFilterable &&
          <Button disabled={Boolean(disabled) && !filtersAlwaysEnabled} variant='contained' color='default' size='small' style={{textTransform: 'none', whiteSpace: 'nowrap', flexShrink: 0, marginRight: '4px'}} startIcon={<FilterListIcon fontSize='inherit' />} onClick={onFiltersToggle} aria-expanded={Boolean(openFilters)}>
            {t('search.filters')}{filtersCount > 0 ? ` (${filtersCount})` : ''}
          </Button>
      }
      {
        leftControls?.length > 0 &&
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            {leftControls.map((control, index) => <React.Fragment key={index}>{control}</React.Fragment>)}
          </Box>
      }
      {numSelected > 0 ? (
        <Typography
          sx={[{
            whiteSpace: 'nowrap'
          }, isFilterable ? {
            marginLeft: '8px'
          } : {
            marginLeft: 0
          }]}
          color="inherit"
          variant="subtitle1"
          component="div"
        >
          {numSelected} selected
        </Typography>
      ) : (
        title ?
          <Typography
            sx={[{
              flex: '1 1 100%',
              color: 'rgba(0, 0, 0, 0.7)'
            }, isFilterable ? {
              marginLeft: '8px'
            } : {
              marginLeft: 0
            }]}
            variant="h7"
            id="tableTitle"
            component="div"
          >
            {title}
            {titleInfo}
          </Typography> :
        <div style={{flex: '1 1 100%', marginLeft: isFilterable ? '8px' : 0}}>
          <Skeleton variant="text" sx={{ fontSize: '1rem', width: '15%' }} />
        </div>
      )}
      {numSelected > 0 && bulkActions && (
        <Box sx={{ display: 'flex', alignItems: 'center', ml: 1, flex: '1 1 100%' }}>
          {bulkActions}
        </Box>
      )}
      <SearchControls
        disabled={disabled}
        onDisplayChange={onDisplayChange}
        display={display}
        orderBy={orderBy}
        order={order}
        onOrderByChange={onOrderByChange}
        sortConfig={sortConfig}
        noCardDisplay={noCardDisplay}
        extraControls={toolbarControl}
        displayOptions={displayOptions}
        resource={resource}
      />
    </Toolbar>
  );
}

const SearchResults = props => {
  const { t } = useTranslation()
  // On a repository page, a notice may lock the writes these actions start (NoticeLocks)
  const lockFor = useNoticeLocks()
  const createSimilarLock = lockFor('createSimilar')
  const createMappingLock = lockFor('addMapping')
  const history = useHistory()
  const [display, setDisplay] = React.useState(props.display || (props.resource === 'references' ? 'source' : 'table'))
  const [cardDisplayAnimation, setCardDisplayAnimation] = React.useState('animation-disappear')
  const [tableDisplayAnimation, setTableDisplayAnimation] = React.useState('animation-appear')
  const [selected, setSelected] = React.useState(props.selected || []);
  const [addToCollectionOpen, setAddToCollectionOpen] = React.useState(false);
  const [cloneToSourceOpen, setCloneToSourceOpen] = React.useState(false);
  const [loadedChildRows, setLoadedChildRows] = React.useState([]);
  const page = props.results?.page;
  const rowsPerPage = props.results?.pageSize;

  const rows = props.results?.results || []
  const allRows = loadedChildRows.length ? [...rows, ...loadedChildRows] : rows
  const referenceSourceGroups = React.useMemo(() => getReferenceSourceGroups(rows), [rows])
  const isReferenceSourceGrouped = props.resource === 'references' && display === 'source'
  const isHierarchyDisplay = props.resource === 'concepts' && props.hierarchySupported && display === 'hierarchy'
  const onDisplayChange = async (newDisplay, ms) => {
    if(newDisplay !== display)
      GAService.recordDisplayEvent(props.resource, newDisplay)
    if(['table', 'source', 'hierarchy'].includes(newDisplay)) {
      setCardDisplayAnimation('animation-disappear')
      setTableDisplayAnimation('animation-appear')
    } else {
      setCardDisplayAnimation('animation-appear')
      setTableDisplayAnimation('animation-disappear')
    }
    await new Promise(r => setTimeout(r, ms))
    if(newDisplay !== display) {
      setSelected([])
      props.onSelect && props.onSelect([])
      setLoadedChildRows([])
    }
    setDisplay(newDisplay)
    props.onDisplayChange(newDisplay)
  }

  const onChildRowsLoaded = children => setLoadedChildRows(prev => uniqBy([...prev, ...children], child => child.version_url || child.url || child.id))

  const handleChangePage = (event, newPage) => {
    props.onPageChange(newPage + 1, rowsPerPage)
  };

  const handleChangeRowsPerPage = (event) => {
    const _pageSize = parseInt(event.target.value, 10)
    props.onPageChange(1, _pageSize)
  };

  const handleSelectAllClick = (event) => {
    if (event.target.checked) {
      const newSelected = rows.map((n) => n.version_url || n.url || n.id);
      setSelected(newSelected);
      props.onSelect(newSelected)
      return;
    }
    setSelected([]);
    props.onSelect([])
  };

  const handleClick = (event, id) => {
    event.preventDefault()
    event.stopPropagation()

    const selectedIndex = selected.indexOf(id);
    let newSelected = [];

    if (selectedIndex === -1) {
      newSelected = newSelected.concat(selected, id);
    } else if (selectedIndex === 0) {
      newSelected = newSelected.concat(selected.slice(1));
    } else if (selectedIndex === selected.length - 1) {
      newSelected = newSelected.concat(selected.slice(0, -1));
    } else if (selectedIndex > 0) {
      newSelected = newSelected.concat(
        selected.slice(0, selectedIndex),
        selected.slice(selectedIndex + 1),
      );
    }
    setSelected(newSelected);
    props.onSelect(newSelected)
  };

  const handleSelectedChange = newSelected => {
    setSelected(newSelected)
    props.onSelect && props.onSelect(newSelected)
  }

  const handleRowClick = (event, id) => {
    event.preventDefault()
    event.stopPropagation()
    const item = allRows.find(row => id == (row.version_url || row.url || row.id)) || false
    if(['concepts', 'mappings', 'references'].includes(props.resource)) {
      props.onShowItemSelect(item)
    } else if (props.resource === 'repos') {
      history.push(item.url)
    } else if (['users', 'orgs'].includes(props.resource)) {
      history.push(item.version_url || item.url)
    }
    setTimeout(() => document.querySelector('.show-item')?.scrollIntoViewIfNeeded(), 100)
  };

  const isSelected = (id) => selected.indexOf(id) !== -1;
  const showItem = props.selectedToShow
  const isItemShown = id => (showItem?.version_url || showItem?.url || showItem?.id) === id

  // Avoid a layout jump when reaching the last page with empty rows.
  const getTitle = () => {
    const { results, resource, title } = props
    if(title)
      return title
    if(props.isMatch)
      return 'Matched Candidates'
    const total = results?.total
    if(isNumber(total) && !isNaN(total)) {
      const isMore = total && total === 10000;
      if(isReferenceSourceGrouped)
        return `${total.toLocaleString()}${isMore ? '+' : ''} ${t('search.references').toLowerCase()} · ${referenceSourceGroups.length.toLocaleString()} ${t(referenceSourceGroups.length === 1 ? 'reference.source' : 'reference.sources').toLowerCase()}`
      return total.toLocaleString() + (isMore ? '+' : '') + ' ' + t(`search.${resource}`).toLowerCase()
    }
  }

  const columns = resolveColumns({
    resource: props.resource, nested: props.nested, baseURL: props.baseURL,
    excludedColumns: props.excludedColumns, extraColumns: props.extraColumns,
    properties: props.properties, propertyDefinition: props.propertyDefinition, propertyFilters: props.propertyFilters
  })
  const sortConfig = getSortConfig(props.resource, props.nested, Boolean(props.searchedText), columns)

  const resultsProps = {
    handleClick: props.onSelect ? handleClick : false,
    handleRowClick: handleRowClick,
    handleSelectAllClick: props.onSelect ? handleSelectAllClick : false,
    selected: selected,
    results: props.results,
    resource: props.resource,
    isSelected: isSelected,
    isItemShown: isItemShown,
    bgColor: props.bgColor,
    onOrderByChange: props.onOrderByChange,
    isSplitView: Boolean(props.selectedToShow?.id),
    nested: props.nested,
    style: props.resultContainerStyle,
    order: props.order,
    orderBy: props.orderBy,
    selectedToShowItem: props.selectedToShow,
    size: props.resultSize,
    excludedColumns: props.excludedColumns,
    extraColumns: props.extraColumns,
    properties: props.properties,
    propertyDefinition: props.propertyDefinition,
    propertyFilters: props.propertyFilters,
    loading: props.loading
  }
  const noCardDisplay = props.resource !== 'concepts' || props.noCardDisplay

  const isCardDisplay = !noCardDisplay && display === 'card'

  const selectedRows = allRows.filter(row => selected.includes(row.version_url || row.url || row.id))

  const addToCollectionBulkAction = ['concepts', 'mappings'].includes(props.resource) && isLoggedIn() && selected.length > 0
    ? (
      <Button
        key='add-to-collection'
        startIcon={<AddIcon fontSize='inherit' />}
        variant='contained'
        size='small'
        sx={{textTransform: 'none', whiteSpace: 'nowrap'}}
        onClick={() => setAddToCollectionOpen(true)}
      >
        {t('addToCollection.add_to_collection')}
      </Button>
    ) : null

  const cloneToSourceBulkAction = props.resource === 'concepts' && isLoggedIn() && selected.length > 0
    ? (
      <Button
        key='clone-to-source'
        startIcon={<CloneIcon fontSize='inherit' />}
        variant='contained'
        size='small'
        sx={{textTransform: 'none', whiteSpace: 'nowrap', marginLeft: '8px'}}
        onClick={() => setCloneToSourceOpen(true)}
      >
        {t('cloneToSource.clone_to_source')}
      </Button>
    ) : null

  const createSimilarBulkAction = ['concepts', 'mappings'].includes(props.resource) && Boolean(props.onCreateSimilarClick) && currentUserHasAccess() && selectedRows.length === 1
    ? (
      <LockTooltip key='create-similar' title={createSimilarLock} placement='bottom' display='inline-block'>
        <Button
          startIcon={<RepeatIcon fontSize='inherit' />}
          endIcon={createSimilarLock ? <LockIcon fontSize='inherit' /> : undefined}
          disabled={Boolean(createSimilarLock)}
          variant='contained'
          size='small'
          sx={{textTransform: 'none', whiteSpace: 'nowrap', marginLeft: '8px'}}
          onClick={() => {
            GAService.recordActionEvent('Create Similar', `create_similar_${props.resource.slice(0, -1)}`, selectedRows[0]?.id || selectedRows[0]?.url, {
              resource: props.resource,
              url: selectedRows[0]?.url
            })
            props.onCreateSimilarClick(selectedRows[0])
          }}
        >
          {t('repo.create_similar')}
        </Button>
      </LockTooltip>
    ) : null


  const createSimilarRepoLink = ['repos', 'sources', 'collections'].includes(props.resource) && selectedRows.length === 1
                                ? createSimilarRepoHref(selectedRows[0])
                                : false
  const createSimilarRepoBulkAction = createSimilarRepoLink
    ? (
      <Button
        key='create-similar-repo'
        startIcon={<RepeatIcon fontSize='inherit' />}
        variant='contained'
        size='small'
        sx={{textTransform: 'none', whiteSpace: 'nowrap', marginLeft: '8px'}}
        href={createSimilarRepoLink}
        onClick={() => GAService.recordActionEvent('Create Similar', 'create_similar_repo', selectedRows[0]?.short_code || selectedRows[0]?.id, {
          resource: props.resource,
          url: selectedRows[0]?.url
        })}
      >
        {t('repo.create_similar')}
      </Button>
    ) : null

  const orderedSelectedRows = compact(selected.map(id => allRows.find(row => (row.version_url || row.url || row.id) === id)))

  const createMappingBulkAction = props.resource === 'concepts' && Boolean(props.onCreateMappingClick) && currentUserHasAccess() && [1, 2].includes(orderedSelectedRows.length)
    ? (
      <LockTooltip key='create-mapping' title={createMappingLock} placement='bottom' display='inline-block'>
        <Button
          startIcon={<MappingIcon fontSize='inherit' />}
          endIcon={createMappingLock ? <LockIcon fontSize='inherit' /> : undefined}
          disabled={Boolean(createMappingLock)}
          variant='contained'
          size='small'
          sx={{textTransform: 'none', whiteSpace: 'nowrap', marginLeft: '8px'}}
          onClick={() => props.onCreateMappingClick(orderedSelectedRows)}
        >
          {t('mapping.create_mapping')}
        </Button>
      </LockTooltip>
    ) : null

  const displayOptions = props.resource === 'references' ? [
    {id: 'source', labelKey: 'reference.group_by_source'},
    {id: 'table', labelKey: 'reference.ungrouped'},
  ] : (props.resource === 'concepts' && props.hierarchySupported) ? [
    {id: 'table', labelKey: 'search.table'},
    ...(noCardDisplay ? [] : [{id: 'card', labelKey: 'search.card'}]),
    {id: 'hierarchy', labelKey: 'search.hierarchy'},
  ] : undefined
  const toolbarControl = props.toolbarControl
  const allBulkActions = [addToCollectionBulkAction, cloneToSourceBulkAction, createMappingBulkAction, createSimilarBulkAction, createSimilarRepoBulkAction, props.extraBulkActions].filter(Boolean)
  const bulkActionsElement = allBulkActions.length > 0 ? <>{allBulkActions}</> : null
  const leftControls = (props.fixedLeftControls || []).filter(Boolean)

  React.useEffect(() => {
    setSelected(props.selected || [])
  }, [props.selected])

  React.useEffect(() => {
    setDisplay(props.display || (props.resource === 'references' ? 'source' : 'table'))
  }, [props.resource, props.display])


  const totalResults = props.results?.total || 0
  const pageSize = rowsPerPage || 25
  const isSearchIndexQuery = props.searchIndexQuery === undefined || props.searchIndexQuery
  const isResultWindowCapped = isSearchIndexQuery && props.resource !== 'references' && !props.isMatch && totalResults > MAX_SEARCH_RESULT_WINDOW
  const paginationCount = props.isMatch ?
                          -1 :
                          (isResultWindowCapped ? Math.floor(MAX_SEARCH_RESULT_WINDOW / pageSize) * pageSize : totalResults)

  const defaultLabelDisplayedRows = ({ from, to, count }) => `${from}–${to} of ${count !== -1 ? (isResultWindowCapped ? totalResults : count)?.toLocaleString() : (props.isMatch ? 'many' : `more than ${to?.toLocaleString()}`)}`

  return (
    <Box sx={{ width: '100%', background: 'inherit', height: '100%', ...props.sx }}>
      {
      !props.noToolbar &&
          <ResultsToolbar
            numSelected={selected.length}
            title={getTitle()}
            titleInfo={props.titleInfo}
            onFiltersToggle={props.onFiltersToggle}
            openFilters={props.openFilters}
            disabled={props.noResults}
            isFilterable={props.isFilterable}
            onDisplayChange={onDisplayChange}
            display={display}
            sortConfig={(props.noSorting || isHierarchyDisplay) ? false : sortConfig}
            order={props.order}
            orderBy={props.orderBy}
            onOrderByChange={props.onOrderByChange}
            noCardDisplay={noCardDisplay}
            toolbarControl={toolbarControl}
            appliedFilters={props.appliedFilters}
            availableFilterFields={props.results?.facets && keys(props.results.facets)}
            displayOptions={displayOptions}
            bulkActions={bulkActionsElement}
            leftControls={leftControls}
            resource={props.resource}
            retiredFilterApplied={props.retiredFilterApplied}
            filtersAlwaysEnabled={props.filtersAlwaysEnabled}
          />
      }
      {
        props.noResults ?
          <NoResults searchedText={props.searchedText} height={props.height} /> :
        <React.Fragment>
          {
            isReferenceSourceGrouped ?
              <ReferenceSourceGroupedResults
                {...resultsProps}
                onSelectedChange={handleSelectedChange}
              /> :
            isCardDisplay ?
              <CardResults {...resultsProps} className={cardDisplayAnimation} /> :
            <TableResults
              {...resultsProps}
              className={tableDisplayAnimation}
              hierarchical={isHierarchyDisplay}
              baseURL={props.baseURL}
              onRowsLoaded={onChildRowsLoaded}
            />
          }
          {
          !props.noPagination &&
              <TablePagination
                rowsPerPageOptions={[10, 25, 50, 100]}
                component="div"
                count={paginationCount}
                rowsPerPage={pageSize}
                page={(page || 1) - 1}
                onPageChange={handleChangePage}
                onRowsPerPageChange={handleChangeRowsPerPage}
                showFirstButton
                showLastButton={!isResultWindowCapped}
                labelDisplayedRows={defaultLabelDisplayedRows}
                sx={{
                  width: '100%',
                  '.MuiToolbar-root': {
                    height: '40px',
                    minHeight: '40px'
                  },
                  '& .MuiTablePagination-actions svg': { color: 'surface.contrastText'},
                  '& .MuiTablePagination-actions .Mui-disabled.MuiIconButton-root svg': { color: 'rgba(0, 0, 0, 0.26)'}
                }}
              />
          }
        </React.Fragment>
      }
      <AddToCollectionDialog
        open={addToCollectionOpen}
        onClose={() => setAddToCollectionOpen(false)}
        {...(props.resource === 'mappings' ? {mappings: selectedRows} : {concepts: selectedRows})}
      />
      <CloneToSourceDialog
        open={cloneToSourceOpen}
        onClose={() => setCloneToSourceOpen(false)}
        concepts={selectedRows}
      />
    </Box>
  );
}

export default SearchResults
