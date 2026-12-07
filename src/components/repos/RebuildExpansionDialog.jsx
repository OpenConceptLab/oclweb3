import React from "react";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import { Box, Button as MuiButton, CircularProgress, Typography } from "@mui/material";
import { InfoOutlined as InfoIcon, LockOutlined as LockIcon } from "@mui/icons-material";
import { useTranslation } from "react-i18next";

import GAService from "../../services/GAService";
import Dialog from "../common/Dialog";
import DialogTitle from "../common/DialogTitle";
import { LockTooltip } from "../common/NoticeLocks";
import { canSendRebuild } from "./rebuildExpansion";
import { getLocksRecalculated, isReleasedCollectionVersion } from "./releaseUpdates";
import { OperationsContext } from "../app/LayoutContext";
import { showsExpansionMarks } from "./expansionMarks";

// `lock` is the reason the expansion's version notices lock its rebuild (NoticeLocks): Rebuild is disabled and says
// why, while Create Similar, which can write to another version, stays open. While those notices are `pending`,
// Rebuild waits for them.

const RebuildExpansionDialog = ({
  expansion,
  onClose,
  onCreateSimilar,
  onRebuild,
  rebuilding,
  lock,
  pending
}) => {
  const { t } = useTranslation();
  const { toggles } = React.useContext(OperationsContext);
  if (!expansion) return null;
  const showMarks = showsExpansionMarks(toggles);
  const locksRecalculated = showMarks ? getLocksRecalculated(expansion) : null;
  const canRebuild = canSendRebuild({ rebuilding, pending, lock });

  return (
    <Dialog open={Boolean(expansion)} onClose={onClose}>
      <DialogTitle>{t("repo.rebuild_expansion")}</DialogTitle>
      <DialogContent sx={{ padding: "16px 0 0 0 !important" }}>
        {t("repo.rebuild_expansion_message")}
        <br />
        <br />
        {t("repo.rebuild_expansion_compare_message")}
        {showMarks && isReleasedCollectionVersion(expansion.__version) && (
          <>
            <br />
            <br />
            <strong>{t("repo.release_updates.released_nudge")}</strong>
          </>
        )}
        {locksRecalculated && (
          <Box sx={{ display: "flex", gap: 1, mt: 2, p: 1.5, borderRadius: "8px", backgroundColor: "surface.main" }}>
            <InfoIcon sx={{ fontSize: "20px", color: "primary.main" }} />
            <Typography sx={{ fontSize: "14px" }}>
              {t("repo.release_updates.locks_recalculated")}
              {locksRecalculated === "some" && ` ${t("repo.release_updates.locks_kept")}`}
            </Typography>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ padding: "24px 0 0 0" }}>
        <MuiButton
          variant="contained"
          sx={{ textTransform: "none" }}
          disabled={rebuilding}
          onClick={() => {
            GAService.recordActionEvent("Expansion", "create_similar_expansion", expansion.mnemonic || expansion.url, { expansion: expansion.url });
            onCreateSimilar(expansion);
          }}
        >
          {t("repo.create_similar")}
        </MuiButton>
        <LockTooltip title={lock} placement="top" display="inline-block">
          <MuiButton
            color="error"
            variant="contained"
            sx={{ textTransform: "none" }}
            disabled={!canRebuild}
            startIcon={rebuilding ? <CircularProgress size={16} color="inherit" /> : undefined}
            endIcon={lock ? <LockIcon fontSize="inherit" /> : undefined}
            onClick={() => canRebuild && onRebuild(expansion)}
          >
            {rebuilding ? t("repo.rebuilding") : t("repo.rebuild")}
          </MuiButton>
        </LockTooltip>
        <MuiButton
          variant="outlined"
          sx={{ textTransform: "none" }}
          onClick={onClose}
        >
          {t("common.cancel")}
        </MuiButton>
      </DialogActions>
    </Dialog>
  );
};

export default RebuildExpansionDialog;
