import React from "react";
import {
  Box,
  DialogContent,
  DialogActions,
  Divider,
  Typography,
  Button as MuiButton
} from "@mui/material";
import { useTranslation } from "react-i18next";

import Dialog from "../common/Dialog";
import DialogTitle from "../common/DialogTitle";
import ExpansionHealthSection from "./ExpansionHealthSection";
import RepoVersionChips from "./RepoVersionChips";

const ExpansionDetailsDialog = ({ expansion, onClose }) => {
  const { t } = useTranslation();
  if (!expansion) return null;

  return (
    <Dialog open={Boolean(expansion)} onClose={onClose}>
      <DialogTitle>
        {t("repo.expansion_details_title", { mnemonic: expansion.mnemonic })}
      </DialogTitle>
      <DialogContent sx={{ padding: "16px 0 0 0 !important", "& a:not(.MuiChip-root)": { color: "primary.main" } }}>
        <ExpansionHealthSection expansion={expansion} />
        <Typography
          sx={{
            fontSize: "15px",
            fontWeight: 700,
            color: "surface.contrastText"
          }}
        >
          {t("repo.version.expansion_form.parameters")}
        </Typography>
        <Box
          component="pre"
          sx={{
            mt: 1,
            mb: 2,
            p: 1.5,
            borderRadius: "8px",
            backgroundColor: "surface.main",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word"
          }}
        >
          {JSON.stringify(expansion.parameters || {}, null, 2)}
        </Box>

        <Divider />

        <Typography
          sx={{
            mt: 2,
            mb: 1,
            fontSize: "15px",
            fontWeight: 700,
            color: "surface.contrastText"
          }}
        >
          {t("repo.repo_versions")}
        </Typography>
        <RepoVersionChips expansion={expansion} />
      </DialogContent>
      <DialogActions sx={{ padding: "24px 0 0 0" }}>
        <MuiButton
          variant="outlined"
          sx={{ textTransform: "none" }}
          onClick={onClose}
        >
          {t("common.close")}
        </MuiButton>
      </DialogActions>
    </Dialog>
  );
};

export default ExpansionDetailsDialog;
