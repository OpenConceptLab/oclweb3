import React from "react";
import {
  Box,
  Button as MuiButton,
  Collapse,
  DialogActions,
  DialogContent,
  Divider,
  IconButton,
  Typography
} from "@mui/material";
import {
  Close as CloseIcon,
  ErrorOutlineOutlined as ProblemIcon,
  ExpandMore as ExpandIcon,
  InfoOutlined as InfoIcon
} from "@mui/icons-material";
import { useTranslation } from "react-i18next";

import Dialog from "../common/Dialog";
import DialogTitle from "../common/DialogTitle";
import ExpansionHealthSection from "./ExpansionHealthSection";
import RepoVersionChips from "./RepoVersionChips";
import { OperationsContext } from "../app/LayoutContext";
import { showsExpansionMarks } from "./expansionMarks";

const headingSx = { fontSize: "15px", fontWeight: 700, color: "surface.contrastText" };

// the repo versions while the expansion marks are off (expansionMarks.js)
const RepoVersionList = ({ title, versions = [], emptyLabel }) => (
  <Box sx={{ mt: 2 }}>
    <Typography sx={headingSx}>{title} ({versions.length.toLocaleString()})</Typography>
    {versions.length ? (
      <Box component="ul" sx={{ pl: 2.5, mt: 1, mb: 0 }}>
        {versions.map(version => (
          <li key={version.version_url || `${version.owner}-${version.short_code}-${version.version}`}>
            <a href={version.version_url}>{`${version.owner} / ${version.short_code}:${version.version}`}</a>
          </li>
        ))}
      </Box>
    ) : (
      <Typography sx={{ mt: 1, fontSize: "13px", color: "secondary.main" }}>{emptyLabel}</Typography>
    )}
  </Box>
);

const Parameters = ({ expansion }) => {
  const { t } = useTranslation();
  return (
    <>
      <Typography sx={headingSx}>{t("repo.version.expansion_form.parameters")}</Typography>
      <Box component="pre" sx={{ mt: 1, mb: 2, p: 1.5, borderRadius: "8px", backgroundColor: "surface.main", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
        {JSON.stringify(expansion.parameters || {}, null, 2)}
      </Box>
    </>
  );
};

// An expansion's details. With the marks on, it leads with one bold statement, at most one more line and one action
// (`words`: what its mark says, as its chip's tooltip does), then everything its chips leave out: its health with the
// marks an owner sees (staff see the back end's too), its parameters and its repo versions.
const ExpansionDetailsDialog = ({ expansion, words, onClose }) => {
  const { t } = useTranslation();
  const { toggles } = React.useContext(OperationsContext);
  const [open, setOpen] = React.useState(true);
  React.useEffect(() => setOpen(true), [expansion?.url]);
  if (!expansion) return null;

  if (!showsExpansionMarks(toggles)) return (
    <Dialog open onClose={onClose}>
      <DialogTitle>{t("repo.expansion_details_title", { mnemonic: expansion.mnemonic })}</DialogTitle>
      <DialogContent sx={{ padding: "16px 0 0 0 !important" }}>
        <Parameters expansion={expansion} />
        <Divider />
        <RepoVersionList title={t("repo.explicit_repo_versions")} versions={[...(expansion.explicit_source_versions || []), ...(expansion.explicit_collection_versions || [])]} emptyLabel={t("common.none")} />
        <RepoVersionList title={t("repo.evaluated_repo_versions")} versions={[...(expansion.evaluated_source_versions || []), ...(expansion.evaluated_collection_versions || [])]} emptyLabel={t("common.none")} />
      </DialogContent>
      <DialogActions sx={{ padding: "24px 0 0 0" }}>
        <MuiButton variant="outlined" sx={{ textTransform: "none" }} onClick={onClose}>{t("common.close")}</MuiButton>
      </DialogActions>
    </Dialog>
  );

  const { statement, line, action, problem } = words || {};
  const Icon = problem ? ProblemIcon : InfoIcon;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="expansion-details-statement">
      <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
        <Icon sx={{ color: problem ? "warning.main" : "secondary.main", mt: "3px", flexShrink: 0 }} />
        <Box sx={{ flex: "1 1 auto", minWidth: 0 }}>
          <DialogTitle id="expansion-details-statement" component="h2" sx={{ p: 0 }}>
            <Box component="span" sx={{ display: "block", fontSize: "20px", fontWeight: 600, lineHeight: 1.35 }}>{statement || expansion.mnemonic}</Box>
          </DialogTitle>
          {line && <Typography sx={{ fontSize: "14px", lineHeight: 1.45, color: "surface.contrastText", mt: 0.5 }}>{line}</Typography>}
          {action && (
            <Box sx={{ mt: 2 }}>
              <MuiButton
                variant="contained"
                size="small"
                disabled={Boolean(action.disabled)}
                onClick={() => {
                  onClose();
                  action.onClick();
                }}
                sx={{ textTransform: "none", borderRadius: "100px", px: 2, boxShadow: "none" }}
              >
                {action.label}
              </MuiButton>
              {/* why the action waits, in words a keyboard, a screen reader and a phone all get */}
              {action.disabled && action.reason && (
                <Typography sx={{ fontSize: "12px", color: "secondary.main", mt: 0.75 }}>{action.reason}</Typography>
              )}
            </Box>
          )}
          <MuiButton
            size="small"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            endIcon={<ExpandIcon sx={{ transition: "transform 0.2s", transform: open ? "rotate(180deg)" : "none" }} />}
            sx={{ textTransform: "none", mt: 1.5, ml: "-5px", color: "surface.contrastText" }}
          >
            {t("common.details")}
          </MuiButton>
        </Box>
        <IconButton size="small" onClick={onClose} aria-label={t("common.close")} sx={{ mt: "-4px", mr: "-8px" }}>
          <CloseIcon />
        </IconButton>
      </Box>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ pt: 1, pl: "36px", "& a:not(.MuiChip-root)": { color: "primary.main" } }}>
          <Typography sx={{ fontSize: "13px", color: "secondary.main", mb: 1 }}>{expansion.mnemonic}</Typography>
          <ExpansionHealthSection expansion={expansion} />
          <Parameters expansion={expansion} />
          <Divider />
          <Typography sx={{ ...headingSx, mt: 2, mb: 1 }}>{t("repo.repo_versions")}</Typography>
          <RepoVersionChips expansion={expansion} />
        </Box>
      </Collapse>
    </Dialog>
  );
};

export default ExpansionDetailsDialog;
