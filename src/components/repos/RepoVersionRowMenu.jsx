import React from 'react';
import { Divider, Menu, MenuItem, Tooltip } from '@mui/material';
import {
  Add as AddIcon,
  AspectRatio as ExpansionIcon,
  AttachFile as ExternalExportIcon,
  Autorenew as RebuildIcon, // eslint-disable-line spellcheck/spell-checker
  CheckCircleOutlined as DefaultIcon,
  ContentCopy as CopyIcon,
  DeleteOutlined as DeleteIcon,
  Download as ExportIcon,
  EditOutlined as EditIcon,
  InfoOutlined as DetailsIcon,
  LayersClear as ClearProcessingIcon,
  LibraryAddOutlined as CreateSimilarIcon,
  ListAlt as AttributesIcon,
  ManageSearch as ReindexIcon,
  NewReleases as ReleaseIcon,
  OpenInNew as OpenInNewIcon,
  Summarize as SummaryIcon,
  Visibility as VisibilityIcon
} from '@mui/icons-material';

import { isLoggedIn, isStaffUser } from '../../common/utils';
import { areSeedStagesComplete, isExportAvailable, isVersionProcessing } from './processingStages';
import { getPreviousVersionURL, isHeadVersion } from './versionsTab.styles';
import { LockMark } from '../common/NoticeLocks';

// Declarative row-action menu shared by SourceVersionsTab/CollectionVersionsTab so the
// anchor/open/close chrome isn't hand-rolled per tab. `items` entries are either
// { divider: true } or { key, label, icon, onClick, disabled, danger, tooltip, lock }. `lock` is the reason a
// repository notice locks the action (NoticeLocks): the item is disabled, shows a lock and says why.
// It opens under its three-dot button, right-aligned with it, as the design system's KebabMenu does.
const RepoVersionRowMenu = ({ anchorEl, open, onClose, items = [] }) => (
  <Menu
    anchorEl={anchorEl}
    open={open}
    onClose={onClose}
    anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
    transformOrigin={{ vertical: 'top', horizontal: 'right' }}
  >
    {items.map((_item, index) => {
      if (_item.divider) return <Divider key={`divider-${index}`} />;
      const item = _item.lock ? { ..._item, disabled: true, tooltip: _item.lock } : _item;

      const menuItem = (
        <MenuItem
          key={item.tooltip ? undefined : item.key}
          disabled={item.disabled}
          onClick={() => {
            onClose();
            item.onClick();
          }}
          sx={item.danger ? { color: 'error.main', '& .MuiSvgIcon-root': { color: 'error.main' } } : undefined}
        >
          {item.icon && React.cloneElement(item.icon, { fontSize: 'small', sx: { mr: 1 } })}
          {item.label}
          {item.lock && <LockMark />}
        </MenuItem>
      );

      if (!item.tooltip) return menuItem;

      return (
        <Tooltip key={item.key} title={item.tooltip} placement="left">
          <span style={{ display: 'block' }}>{menuItem}</span>
        </Tooltip>
      );
    })}
  </Menu>
);

// What the menus of a collection's versions and of their expansions hold, as RepoVersionRowMenu's items. Everyone who
// sees a version has its menu; what writes is in it only with hasAccess. `on` holds what each action does. releaseWait:
// why Release waits on the version (getReleaseWait), or null.
export const getVersionMenuItems = ({ t, version, expansions, hasAccess, lockFor, releaseWait, on }) => {
  const isHead = isHeadVersion(version);
  const released = Boolean(version.released);
  const canDeleteVersion = !isHead && !released && expansions.length === 0;
  const processing = isVersionProcessing(version);
  const processingReason = processing ? t('repo.action_disabled_while_processing') : undefined;
  const exportPending = processing && !isExportAvailable(version);
  // The API exports HEAD for those who can edit it, and any other version for everyone who's signed in.
  const canExport = isHead ? hasAccess : isLoggedIn();
  // Compare reads the version's content, which isn't there until seeding ends.
  const seedPending = processing && !areSeedStagesComplete(version);

  const items = [
    { key: 'explore', label: t('repo.explore_version'), icon: <VisibilityIcon />, onClick: () => on.explore(version) },
    { key: 'attributes', label: t('common.view_attributes'), icon: <AttributesIcon />, onClick: () => on.viewAttributes(version) },
    { key: 'copy', label: t('common.copy_api_url'), icon: <CopyIcon />, onClick: () => on.copyURL(version) },
    { key: 'export', label: t('repo.export_version'), icon: <ExportIcon />, disabled: !canExport || exportPending, tooltip: exportPending ? t('repo.export_not_ready_tooltip') : undefined, onClick: () => on.exportVersion(version) },
    { key: 'external-exports', label: t('repo.external_exports'), icon: <ExternalExportIcon />, disabled: !isLoggedIn() || isHead, onClick: () => on.viewExternalExports(version) },
    { key: 'compare', label: t('repo.compare_with_previous'), icon: <OpenInNewIcon />, disabled: !getPreviousVersionURL(version) || seedPending, tooltip: seedPending ? t('repo.action_disabled_until_seeded') : undefined, onClick: () => on.compare(version) },
    { divider: true }
  ];
  if (hasAccess)
    items.push({ key: 'new-expansion', label: t('repo.new_expansion'), icon: <AddIcon />, disabled: processing, tooltip: processingReason, onClick: () => on.addExpansion(version) });
  items.push({ key: 'manage-expansions', label: t('repo.expansions'), icon: <ExpansionIcon />, disabled: !expansions.length, onClick: () => on.toggleExpansions(version) });

  if (hasAccess) {
    items.push(
      { divider: true },
      { key: 'edit', label: t('common.edit'), icon: <EditIcon />, disabled: !isHead && processing, tooltip: isHead ? undefined : processingReason, lock: lockFor(isHead ? 'editRepo' : 'editVersion'), onClick: () => on.edit(version) },
      { key: 'release', label: released ? t('repo.unrelease_version') : t('repo.release_version'), icon: <ReleaseIcon />, disabled: isHead || processing || Boolean(releaseWait), tooltip: releaseWait || processingReason, lock: isHead ? null : lockFor('releaseVersion'), onClick: () => on.release(version) },
      { key: 'recompute-summary', label: t('repo.recompute_summary'), icon: <SummaryIcon />, disabled: processing, tooltip: processingReason, onClick: () => on.recomputeSummary(version) }
    );
  }

  if (isStaffUser() && processing) {
    items.push(
      { divider: true },
      { key: 'clear-processing', label: t('repo.clear_processing'), icon: <ClearProcessingIcon />, onClick: () => on.clearProcessing(version) }
    );
  }

  if (hasAccess) {
    items.push(
      { divider: true },
      { key: 'delete', label: t('repo.delete_repo_version'), icon: <DeleteIcon />, disabled: !canDeleteVersion || processing, tooltip: processingReason, lock: canDeleteVersion ? lockFor('deleteVersion') : null, danger: true, onClick: () => on.remove(version) }
    );
  }

  return items;
};

// An expansion's menu: an icon on every item, as a version's has, and a divider before Delete. `leading` items come
// first, under a divider of their own (what a newer release offers); `setDefaultItem`, when given, is Set as default's
// item in place of the plain one (a new expansion made for newer releases sets itself as default with its checks).
// `newExpansionLabel`, with the marks on, names Create similar as every other way to the New Expansion screen.
export const getExpansionMenuItems = ({ t, expansion, hasAccess, processing, lockFor, getReindexWip, on, leading = [], setDefaultItem, newExpansionLabel }) => {
  const tooltip = processing ? t('repo.action_disabled_while_processing') : undefined;

  const items = leading.length ? [...leading, { divider: true }] : [];
  if (hasAccess && !expansion.default)
    items.push(setDefaultItem ?
      { key: 'set-default', icon: <DefaultIcon />, ...setDefaultItem } :
      { key: 'set-default', label: t('repo.set_as_default'), icon: <DefaultIcon />, disabled: processing, tooltip, lock: lockFor('editExpansions'), onClick: on.setDefault });
  if (hasAccess) {
    items.push(
      { key: 'create-similar', label: newExpansionLabel || t('repo.create_similar'), icon: <CreateSimilarIcon />, disabled: processing, tooltip, onClick: on.createSimilar },
      { key: 'rebuild', label: t('repo.rebuild'), icon: <RebuildIcon />, disabled: processing, tooltip, lock: lockFor('editExpansions'), onClick: on.rebuild }
    );
  }
  items.push({ key: 'details', label: t('common.details'), icon: <DetailsIcon />, onClick: on.viewDetails });
  if (isStaffUser()) {
    [
      { contentType: 'concepts', label: t('repo.reindex_concepts') },
      { contentType: 'mappings', label: t('repo.reindex_mappings') }
    ].forEach(({ contentType, label }) => {
      const wip = getReindexWip(contentType);
      items.push({
        key: `reindex-${contentType}`,
        label,
        icon: <ReindexIcon />,
        disabled: Boolean(wip) || processing,
        tooltip: wip
          ? (wip.taskId ? t('repo.reindex_in_progress_tooltip_with_id', { id: wip.taskId }) : t('repo.reindex_in_progress_tooltip'))
          : tooltip,
        onClick: () => on.reindex(contentType)
      });
    });
  }
  if (hasAccess)
    items.push(
      { divider: true },
      { key: 'delete', label: t('common.delete_label'), icon: <DeleteIcon />, danger: true, disabled: Boolean(expansion.default) || processing, tooltip, lock: expansion.default ? null : lockFor('editExpansions'), onClick: on.remove }
    );

  return items;
};

export default RepoVersionRowMenu;
