import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View, type LayoutRectangle, type ViewInstance } from "react-native";
import { useCreateStaffTask, useCreateStaffTaskType, useStaffTaskSummary, useStaffTaskTypes, useStaffTasks } from "../../hooks/useStaffTasks";
import { useAppTheme } from "../../hooks/useAppTheme";
import type { StaffTaskKind, StaffTaskTypeItem } from "../../services/adminService";
import { FormModal } from "../ui/FormModal";
import { formatApiUserMessage } from "../../utils/apiErrors";
import { useLanguage } from "../../utils/i18n";
import { BottomSheet, useSheetLayout } from "../ui/BottomSheet";

const REGULAR = "Poppins_400Regular";
const MEDIUM = "Poppins_500Medium";
const SEMIBOLD = "Poppins_600SemiBold";
const BOLD = "Poppins_700Bold";

const KINDS: { id: string; label: string }[] = [
  { id: "call_user", label: "Called a user" },
  { id: "raw_material_rate", label: "Raw material rate" },
  { id: "egg_rate", label: "Egg rate" },
  { id: "broiler_rate", label: "Broiler rate" },
  { id: "cull_rate", label: "Cull rate" },
  { id: "other", label: "Other" },
];

function kindLabel(kind: string) {
  return KINDS.find((item) => item.id === kind)?.label ?? kind;
}

function typeTitle(item: StaffTaskTypeItem, t: (text: string) => string) {
  return item.is_builtin ? t(item.label) : item.label;
}

function TaskTypeDropdown({
  value,
  types,
  onChange,
  allowAll = false,
  allowAdd = false,
  onAdd,
}: {
  value: string;
  types: StaffTaskTypeItem[];
  onChange: (slug: string) => void;
  allowAll?: boolean;
  allowAdd?: boolean;
  onAdd?: () => void;
}) {
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const triggerRef = useRef<ViewInstance>(null);
  const [open, setOpen] = useState(false);
  const [menuBox, setMenuBox] = useState<LayoutRectangle | null>(null);
  const selected = types.find((item) => item.slug === value);
  const sheet = useSheetLayout();
  const triggerLabel = allowAll && !value ? t("All types") : selected ? typeTitle(selected, t) : t("Task");

  const openMenu = () => {
    if (sheet) {
      setOpen(true);
      return;
    }
    triggerRef.current?.measureInWindow((x, y, width, height) => {
      setMenuBox({ x, y, width, height });
      setOpen(true);
    });
  };
  const closeMenu = () => {
    setOpen(false);
    setMenuBox(null);
  };

  const optionRows = (
    <>
      {allowAll ? (
        <Pressable
          onPress={() => {
            onChange("");
            closeMenu();
          }}
          style={{ paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.line }}
        >
          <Text style={{ color: !value ? colors.accent : colors.ink, fontFamily: SEMIBOLD, fontSize: 13 }}>{t("All types")}</Text>
        </Pressable>
      ) : null}
      {types.map((item) => (
        <Pressable
          key={item.slug}
          onPress={() => {
            onChange(item.slug);
            closeMenu();
          }}
          style={{ paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.line }}
        >
          <Text style={{ color: item.slug === value ? colors.accent : colors.ink, fontFamily: MEDIUM, fontSize: 13 }}>
            {typeTitle(item, t)}
          </Text>
        </Pressable>
      ))}
      {allowAdd ? (
        <Pressable
          onPress={() => {
            closeMenu();
            onAdd?.();
          }}
          style={{ paddingHorizontal: 12, paddingVertical: 12 }}
        >
          <Text style={{ color: colors.accent, fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Add task type")}</Text>
        </Pressable>
      ) : null}
    </>
  );

  return (
    <>
      <View ref={triggerRef} collapsable={false} style={{ width: 196, flexShrink: 0 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => (open ? closeMenu() : openMenu())}
          style={{
            height: 40,
            flexDirection: "row",
            alignItems: "center",
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 12,
            backgroundColor: colors.card,
            paddingHorizontal: 12,
          }}
        >
          <Text numberOfLines={1} style={{ flex: 1, color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12 }}>
            {triggerLabel}
          </Text>
          <Ionicons color={colors.muted} name={open ? "chevron-up" : "chevron-down"} size={14} />
        </Pressable>
      </View>
      {sheet ? (
        <BottomSheet onClose={closeMenu} title={t("Task")} visible={open}>
          {optionRows}
        </BottomSheet>
      ) : (
        <Modal transparent visible={open} animationType="fade" onRequestClose={closeMenu}>
          <View style={{ flex: 1 }}>
            <Pressable accessibilityLabel={t("Close")} onPress={closeMenu} style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} />
            {menuBox ? (
              <View
                style={{
                  position: "absolute",
                  top: menuBox.y + menuBox.height + 4,
                  left: menuBox.x,
                  width: Math.max(menuBox.width, 220),
                  maxHeight: 320,
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 12,
                  backgroundColor: colors.card,
                  overflow: "hidden",
                  elevation: 8,
                  shadowColor: "#0F172A",
                  shadowOpacity: 0.16,
                  shadowRadius: 12,
                  shadowOffset: { width: 0, height: 6 },
                }}
              >
                <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{ maxHeight: 320 }}>
                  {optionRows}
              </ScrollView>
              </View>
            ) : null}
          </View>
        </Modal>
      )}
    </>
  );
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StaffTaskPanel({ showStaffName }: { showStaffName: boolean }) {
  const { colors } = useAppTheme();
  const { t, n } = useLanguage();
  const [search, setSearch] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const typesQuery = useStaffTaskTypes(true);
  const taskTypes = typesQuery.data?.length
    ? typesQuery.data
    : KINDS.map((item) => ({ slug: item.id, label: item.label, is_builtin: true }));
  const tasks = useStaffTasks(
    true,
    null,
    showStaffName
      ? {
          q: searchQuery || undefined,
          kind: (kindFilter || undefined) as StaffTaskKind | undefined,
        }
      : undefined,
  );
  const createTask = useCreateStaffTask();
  const createType = useCreateStaffTaskType();
  const [kind, setKind] = useState("call_user");
  const [subject, setSubject] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [confirmAdd, setConfirmAdd] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [typeName, setTypeName] = useState("");
  const [typeError, setTypeError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const noteReady = note.trim().length >= 3;
  const items = tasks.data?.items ?? [];
  const filtering = showStaffName && (searchQuery.length > 0 || kindFilter !== "");
  const titleFor = (slug: string) => {
    const match = taskTypes.find((item) => item.slug === slug);
    return match ? typeTitle(match, t) : t(kindLabel(slug));
  };

  async function saveType() {
    const label = typeName.trim();
    if (label.length < 2 || createType.isPending) return;
    setTypeError("");
    try {
      await createType.mutateAsync(label);
      setTypeName("");
      setAddOpen(false);
    } catch (err) {
      setTypeError(formatApiUserMessage(err, t, { fallback: t("Could not add this task type.") }));
    }
  }

  async function submit() {
    if (!noteReady || createTask.isPending) return;
    setError("");
    try {
      await createTask.mutateAsync({
        kind,
        note: note.trim(),
        subject: subject.trim() || null,
      });
      setNote("");
      setSubject("");
    } catch (err) {
      setError(formatApiUserMessage(err, t, { fallback: t("Could not save this task.") }));
    }
  }

  return (
    <View style={{ gap: 12 }}>
      {showStaffName ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <TextInput
            accessibilityLabel={t("Search name, farmer, or note")}
            onChangeText={setSearch}
            placeholder={t("Search name, farmer, or note")}
            placeholderTextColor={colors.muted}
            style={{
              flexGrow: 1,
              flexBasis: 180,
              maxWidth: 340,
              height: 40,
              borderWidth: 1,
              borderColor: colors.line,
              borderRadius: 12,
              backgroundColor: colors.card,
              paddingHorizontal: 12,
              color: colors.ink,
              fontFamily: REGULAR,
              fontSize: 13,
            }}
            value={search}
          />
          <TaskTypeDropdown
            allowAdd
            allowAll
            onAdd={() => setConfirmAdd(true)}
            onChange={setKindFilter}
            types={taskTypes}
            value={kindFilter}
          />
        </View>
      ) : null}
      {!showStaffName ? (
      <>
      <TaskTypeDropdown onChange={setKind} types={taskTypes} value={kind} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <TextInput
          accessibilityLabel={t("Who or what")}
          onChangeText={setSubject}
          placeholder={t("Farmer name, or what you updated")}
          placeholderTextColor={colors.muted}
          style={{
            flexGrow: 1,
            flexBasis: 180,
            minWidth: 160,
            height: 44,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 12,
            backgroundColor: colors.card,
            paddingHorizontal: 12,
            color: colors.ink,
            fontFamily: REGULAR,
            fontSize: 13,
          }}
          value={subject}
        />
        <TextInput
          accessibilityLabel={t("What did you do?")}
          onChangeText={setNote}
          placeholder={t("What did you do?")}
          placeholderTextColor={colors.muted}
          style={{
            flexGrow: 2,
            flexBasis: 240,
            minWidth: 180,
            height: 44,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 12,
            backgroundColor: colors.card,
            paddingHorizontal: 12,
            color: colors.ink,
            fontFamily: REGULAR,
            fontSize: 13,
          }}
          value={note}
        />
        <Pressable
          accessibilityRole="button"
          disabled={!noteReady || createTask.isPending}
          onPress={() => void submit()}
          style={{
            minHeight: 44,
            minWidth: 108,
            paddingHorizontal: 16,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: !noteReady || createTask.isPending ? "#86EFAC" : colors.accent,
          }}
        >
          {createTask.isPending ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={{ color: "#FFFFFF", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Add task")}</Text>
          )}
        </Pressable>
      </View>
      </>
      ) : null}

      {error ? (
        <Text style={{ color: "#B91C1C", fontFamily: MEDIUM, fontSize: 12 }}>{error}</Text>
      ) : null}

      {showStaffName ? (
        <>
          <FormModal title="Add a task type?" visible={confirmAdd} onClose={() => setConfirmAdd(false)}>
            <Text style={{ color: colors.ink, fontFamily: REGULAR, fontSize: 14, lineHeight: 20 }}>
              {t("This adds a category staff can choose when they log work.")}
            </Text>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setConfirmAdd(false)}
                style={{
                  minHeight: 40,
                  paddingHorizontal: 14,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.line,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Cancel")}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setConfirmAdd(false);
                  setTypeName("");
                  setTypeError("");
                  setAddOpen(true);
                }}
                style={{
                  minHeight: 40,
                  paddingHorizontal: 14,
                  borderRadius: 12,
                  backgroundColor: colors.accent,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: "#FFFFFF", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Yes, add it")}</Text>
              </Pressable>
            </View>
          </FormModal>
          <FormModal title="Add task type" visible={addOpen} onClose={() => setAddOpen(false)}>
            <TextInput
              accessibilityLabel={t("Task type name")}
              onChangeText={setTypeName}
              placeholder={t("Task type name")}
              placeholderTextColor={colors.muted}
              style={{
                height: 44,
                borderWidth: 1,
                borderColor: colors.line,
                borderRadius: 12,
                backgroundColor: colors.cardSoft,
                paddingHorizontal: 12,
                color: colors.ink,
                fontFamily: REGULAR,
                fontSize: 14,
              }}
              value={typeName}
            />
            {typeError ? (
              <Text style={{ marginTop: 8, color: "#B91C1C", fontFamily: MEDIUM, fontSize: 12 }}>{typeError}</Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={typeName.trim().length < 2 || createType.isPending}
              onPress={() => void saveType()}
              style={{
                marginTop: 14,
                alignSelf: "flex-end",
                minHeight: 40,
                paddingHorizontal: 16,
                borderRadius: 12,
                backgroundColor: typeName.trim().length < 2 || createType.isPending ? "#86EFAC" : colors.accent,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {createType.isPending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={{ color: "#FFFFFF", fontFamily: SEMIBOLD, fontSize: 13 }}>{t("Save")}</Text>
              )}
            </Pressable>
          </FormModal>
        </>
      ) : null}

      <Text style={{ color: colors.muted, fontFamily: MEDIUM, fontSize: 12 }}>
        {t("Recent work")}
        {tasks.data ? ` · ${n(tasks.data.total)}` : ""}
      </Text>

      {tasks.isLoading ? (
        <ActivityIndicator color={colors.accent} />
      ) : tasks.isError ? (
        <Text style={{ color: "#B91C1C", fontFamily: REGULAR, fontSize: 12 }}>
          {formatApiUserMessage(tasks.error, t, { fallback: t("Could not load tasks.") })}
        </Text>
      ) : (
        <View
          style={{
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 12,
            backgroundColor: colors.card,
            overflow: "hidden",
          }}
        >
          <ScrollView
            horizontal
            nestedScrollEnabled
            persistentScrollbar
            showsHorizontalScrollIndicator
            contentContainerStyle={{ flexGrow: 1 }}
          >
            <View style={{ flexGrow: 1, minWidth: showStaffName ? 760 : 620 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  backgroundColor: colors.cardSoft,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.line,
                }}
              >
                {showStaffName ? (
                  <Text numberOfLines={1} style={{ flex: 1.1, minWidth: 120, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 11 }}>
                    {t("Staff")}
                  </Text>
                ) : null}
                <Text numberOfLines={1} style={{ flex: 1.1, minWidth: 120, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 11 }}>
                  {t("Task")}
                </Text>
                <Text numberOfLines={1} style={{ flex: 1.3, minWidth: 140, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 11 }}>
                  {t("Who or what")}
                </Text>
                <Text numberOfLines={1} style={{ flex: 2, minWidth: 180, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 11 }}>
                  {t("Note")}
                </Text>
                <Text numberOfLines={1} style={{ width: 118, color: colors.muted, fontFamily: SEMIBOLD, fontSize: 11 }}>
                  {t("When")}
                </Text>
              </View>
              {items.length === 0 ? (
                <Text style={{ paddingHorizontal: 12, paddingVertical: 14, color: colors.muted, fontFamily: REGULAR, fontSize: 13 }}>
                  {t(filtering ? "No matching tasks." : "No tasks logged yet.")}
                </Text>
              ) : (
                <ScrollView
                  nestedScrollEnabled
                  persistentScrollbar
                  showsVerticalScrollIndicator
                  style={{ maxHeight: 320 }}
                >
                  {items.map((item, index) => (
                    <View
                      key={item.id}
                      style={{
                        flexDirection: "row",
                        alignItems: "flex-start",
                        gap: 12,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderBottomWidth: index === items.length - 1 ? 0 : 1,
                        borderBottomColor: colors.line,
                      }}
                    >
                      {showStaffName ? (
                        <Text numberOfLines={2} style={{ flex: 1.1, minWidth: 120, color: colors.ink, fontFamily: SEMIBOLD, fontSize: 12, lineHeight: 16 }}>
                          {item.staff_name}
                        </Text>
                      ) : null}
                      <Text numberOfLines={2} style={{ flex: 1.1, minWidth: 120, color: colors.accent, fontFamily: SEMIBOLD, fontSize: 12, lineHeight: 16 }}>
                        {titleFor(item.kind)}
                      </Text>
                      <Text numberOfLines={2} style={{ flex: 1.3, minWidth: 140, color: colors.ink, fontFamily: MEDIUM, fontSize: 12, lineHeight: 16 }}>
                        {item.subject || "—"}
                      </Text>
                      <Text numberOfLines={2} style={{ flex: 2, minWidth: 180, color: colors.muted, fontFamily: REGULAR, fontSize: 12, lineHeight: 16 }}>
                        {item.note}
                      </Text>
                      <Text style={{ width: 118, color: colors.muted, fontFamily: REGULAR, fontSize: 11, lineHeight: 16 }}>
                        {formatWhen(item.created_at)}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              )}
            </View>
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export function StaffTaskTotalsCard() {
  const { colors } = useAppTheme();
  const { t, n } = useLanguage();
  const summary = useStaffTaskSummary(true);
  const typesQuery = useStaffTaskTypes(true);
  const [open, setOpen] = useState(false);
  const taskTypes = typesQuery.data ?? [];
  const counts = new Map<string, number>();
  for (const person of summary.data?.people ?? []) {
    for (const item of person.by_kind) {
      counts.set(item.kind, (counts.get(item.kind) ?? 0) + item.count);
    }
  }
  const rows = taskTypes.map((type) => ({ ...type, count: counts.get(type.slug) ?? 0 }));
  for (const [slug, count] of counts) {
    if (!rows.some((row) => row.slug === slug)) {
      rows.push({ slug, label: kindLabel(slug), is_builtin: true, count });
    }
  }
  rows.sort((a, b) => b.count - a.count || typeTitle(a, t).localeCompare(typeTitle(b, t)));
  const total = summary.data?.total ?? 0;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        style={{
          marginLeft: 24,
          alignSelf: "center",
          minWidth: 158,
          borderWidth: 1,
          borderColor: colors.line,
          borderRadius: 14,
          backgroundColor: colors.card,
          paddingHorizontal: 14,
          paddingVertical: 10,
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
        }}
      >
        <Text style={{ color: colors.ink, fontFamily: SEMIBOLD, fontSize: 13 }}>{t("All tasks")}</Text>
        <View style={{ alignItems: "flex-end", marginLeft: "auto" }}>
          <Text style={{ color: colors.accent, fontFamily: BOLD, fontSize: 20 }}>{n(total)}</Text>
          <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 10 }}>
            {t(total === 1 ? "task" : "tasks")}
          </Text>
        </View>
      </Pressable>
      <FormModal title="Task totals" visible={open} onClose={() => setOpen(false)}>
        <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={{ maxHeight: 360 }}>
          {rows.map((row) => (
            <View
              key={row.slug}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderBottomColor: colors.line,
              }}
            >
              <Text style={{ flex: 1, color: colors.ink, fontFamily: MEDIUM, fontSize: 14 }}>{typeTitle(row, t)}</Text>
              <Text style={{ color: colors.muted, fontFamily: REGULAR, fontSize: 12 }}>{t("Total")}</Text>
              <Text style={{ minWidth: 28, textAlign: "right", color: colors.accent, fontFamily: BOLD, fontSize: 16 }}>
                {n(row.count)}
              </Text>
            </View>
          ))}
        </ScrollView>
      </FormModal>
    </>
  );
}
