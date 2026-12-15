import React from "react";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import { Box, Button as MuiButton, CircularProgress, IconButton, Typography } from "@mui/material";
import { Close as CloseIcon, LockOutlined as LockIcon } from "@mui/icons-material";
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
// Rebuild waits for them, with a spinner; opened from a three-dot menu, it starts from the notices the menu had read
// (getRebuildNotices), so it's ready at once. It says one phrase and at most one line: a rebuild evaluates the
// expansion's references again and keeps its ID, while Create Similar makes a new one to compare first.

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

  // with the marks off the dialog is main's: its title, two paragraphs and three buttons
  if (!showMarks) return (
    <Dialog open={Boolean(expansion)} onClose={onClose}>
      <DialogTitle>{t("repo.rebuild_expansion")}</DialogTitle>
      <DialogContent sx={{ padding: "16px 0 0 0 !important" }}>
        {t("repo.rebuild_expansion_message")}
        <br />
        <br />
        {t("repo.rebuild_expansion_compare_message")}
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
        <MuiButton variant="outlined" sx={{ textTransform: "none" }} onClick={onClose}>
          {t("common.cancel")}
        </MuiButton>
      </DialogActions>
    </Dialog>
  );

  const isReleased = isReleasedCollectionVersion(expansion.__version);
  const statement = t(isReleased ? "repo.rebuild_dialog.released_statement" : "repo.rebuild_dialog.statement");
  const lineKey = isReleased ? "released_line" : ({ all: "line", some: "line_some" }[locksRecalculated] || "line_members");

  return (
    <Dialog open={Boolean(expansion)} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="rebuild-statement">
      <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
        <Box sx={{ flex: "1 1 auto", minWidth: 0 }}>
          <DialogTitle id="rebuild-statement" component="h2" sx={{ p: 0 }}>
            <Box component="span" sx={{ display: "block", fontSize: "20px", fontWeight: 600, lineHeight: 1.35 }}>{statement}</Box>
          </DialogTitle>
          <Typography sx={{ fontSize: "14px", lineHeight: 1.45, color: "surface.contrastText", mt: 0.5 }}>
            {t(`repo.rebuild_dialog.${lineKey}`)}
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, mt: 2 }}>
            <LockTooltip title={lock} placement="top" display="inline-block">
              <MuiButton
                color={isReleased ? "error" : "primary"}
                variant="contained"
                size="small"
                sx={{ textTransform: "none", borderRadius: "100px", px: 2, boxShadow: "none" }}
                disabled={!canRebuild}
                // while the version's notices are still being read, it says so instead of only turning gray
                startIcon={(rebuilding || (pending && !lock)) ? <CircularProgress size={16} color="inherit" /> : undefined}
                endIcon={lock ? <LockIcon fontSize="inherit" /> : undefined}
                onClick={() => canRebuild && onRebuild(expansion)}
              >
                {rebuilding ? t("repo.rebuilding") : t("repo.rebuild")}
              </MuiButton>
            </LockTooltip>
            <MuiButton
              variant="outlined"
              size="small"
              sx={{ textTransform: "none", borderRadius: "100px", px: 2 }}
              disabled={rebuilding}
              onClick={() => {
                GAService.recordActionEvent("Expansion", "create_similar_expansion", expansion.mnemonic || expansion.url, { expansion: expansion.url });
                onCreateSimilar(expansion);
              }}
            >
              {t("repo.create_similar")}
            </MuiButton>
          </Box>
        </Box>
        <IconButton size="small" onClick={onClose} aria-label={t("common.close")} sx={{ mt: "-4px", mr: "-8px" }}>
          <CloseIcon />
        </IconButton>
      </Box>
    </Dialog>
  );
};

export default RebuildExpansionDialog;
