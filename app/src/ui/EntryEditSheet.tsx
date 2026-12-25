import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, TextInput } from "react-native";

import { deleteEntry, updateEntry } from "../app/health";
import { type Entry } from "../store/entryStore";
import { PlainButton, PrimaryButton } from "./Buttons";
import { DateField } from "./DateField";
import { SheetModal } from "./SheetModal";
import { wellStyle } from "./Surface";
import { useTheme } from "./theme";

/** Edit or delete one quick note or event entry, opened from its list in
 * History. Only those two kinds come here: they never mirror to a health
 * backend, so a local change is the whole change. A note needs its text
 * (an empty note is what Delete is for); an event's comment is optional.
 * Delete takes a second tap, as there is no undo. */
export function EntryEditSheet(props: {
  entry: Entry;
  title: string;
  textRequired: boolean;
  placeholder: string;
  onClose: () => void;
}) {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const [text, setText] = useState(props.entry.valueText ?? "");
  const [date, setDate] = useState(props.entry.date);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const trimmed = text.trim();

  const save = () => {
    if (props.textRequired && trimmed === "") return;
    updateEntry(queryClient, props.entry, {
      date,
      valueText: trimmed === "" ? null : trimmed,
    });
    props.onClose();
  };

  const remove = () => {
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    deleteEntry(queryClient, props.entry);
    props.onClose();
  };

  return (
    <SheetModal
      visible
      title={props.title}
      onClose={props.onClose}
      closeLabel={null}
    >
      <TextInput
        style={[styles.input, wellStyle(theme)]}
        value={text}
        onChangeText={setText}
        placeholder={props.placeholder}
        placeholderTextColor={theme.secondaryText}
        multiline
      />
      <DateField label="Date" value={date} onChange={setDate} />
      <PrimaryButton
        label="Save"
        onPress={save}
        disabled={props.textRequired && trimmed === ""}
      />
      <PlainButton
        label={confirmingDelete ? "Tap Again to Delete" : "Delete"}
        onPress={remove}
      />
      <PlainButton label="Cancel" onPress={props.onClose} />
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 88, padding: 12, fontSize: 16, textAlignVertical: "top" },
});
