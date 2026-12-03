import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

type NoteStatus = "DRAFT" | "ACTIVE" | "DONE";

type HistoryItem = {
  id: string;
  action: string;
  createdAt: string;
};

type Note = {
  id: string;
  title: string;
  content: string;
  status: NoteStatus;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
  history: HistoryItem[];
};

const STORAGE_KEY = "@fieldnote_notes_v1";

const STATUS_META: Record<
  NoteStatus,
  {
    label: string;
    color: string;
    background: string;
  }
> = {
  DRAFT: {
    label: "ЧЕРНОВИК",
    color: "#C3C9A7",
    background: "#363D2D",
  },
  ACTIVE: {
    label: "В РАБОТЕ",
    color: "#F4D66B",
    background: "#554A20",
  },
  DONE: {
    label: "ГОТОВО",
    color: "#B2E497",
    background: "#294A27",
  },
};

function createId() {
  return `${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 9)}`;
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

function createEmptyNote(): Note {
  const now = new Date().toISOString();

  return {
    id: createId(),
    title: "",
    content: "",
    status: "DRAFT",
    isPinned: false,
    createdAt: now,
    updatedAt: now,
    history: [
      {
        id: createId(),
        action: "Запись создана",
        createdAt: now,
      },
    ],
  };
}

export default function App() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [search, setSearch] = useState("");
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [editorVisible, setEditorVisible] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    void loadNotes();
  }, []);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }

    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }, [isLoaded, notes]);

  async function loadNotes() {
    try {
      const savedNotes = await AsyncStorage.getItem(STORAGE_KEY);

      if (savedNotes) {
        setNotes(JSON.parse(savedNotes) as Note[]);
      }
    } catch {
      Alert.alert("Ошибка", "Не удалось загрузить архив заметок.");
    } finally {
      setIsLoaded(true);
    }
  }

  const visibleNotes = useMemo(() => {
    const query = search.trim().toLowerCase();

    return [...notes]
      .filter((note) => {
        if (!query) {
          return true;
        }

        return (
          note.title.toLowerCase().includes(query) ||
          note.content.toLowerCase().includes(query)
        );
      })
      .sort((firstNote, secondNote) => {
        if (firstNote.isPinned !== secondNote.isPinned) {
          return Number(secondNote.isPinned) - Number(firstNote.isPinned);
        }

        return (
          new Date(secondNote.updatedAt).getTime() -
          new Date(firstNote.updatedAt).getTime()
        );
      });
  }, [notes, search]);

  function openNewNote() {
    setSelectedNote(createEmptyNote());
    setEditorVisible(true);
  }

  function openNote(note: Note) {
    setSelectedNote({
      ...note,
      history: [...note.history],
    });

    setEditorVisible(true);
  }

  function closeEditor() {
    setEditorVisible(false);
    setSelectedNote(null);
  }

  function updateSelectedNote(changes: Partial<Note>) {
    setSelectedNote((currentNote) => {
      if (!currentNote) {
        return null;
      }

      return {
        ...currentNote,
        ...changes,
      };
    });
  }

  function saveNote() {
    if (!selectedNote) {
      return;
    }

    const title = selectedNote.title.trim();
    const content = selectedNote.content.trim();

    if (!title && !content) {
      Alert.alert("Пустая запись", "Добавь заголовок или содержание заметки.");
      return;
    }

    const currentDate = new Date().toISOString();
    const noteExists = notes.some((note) => note.id === selectedNote.id);

    const noteToSave: Note = {
      ...selectedNote,
      title: title || "БЕЗ НАЗВАНИЯ",
      content,
      updatedAt: currentDate,
      history: [
        ...selectedNote.history,
        {
          id: createId(),
          action: noteExists ? "Запись обновлена" : "Запись сохранена",
          createdAt: currentDate,
        },
      ],
    };

    setNotes((currentNotes) => {
      const exists = currentNotes.some((note) => note.id === noteToSave.id);

      if (!exists) {
        return [noteToSave, ...currentNotes];
      }

      return currentNotes.map((note) =>
        note.id === noteToSave.id ? noteToSave : note
      );
    });

    closeEditor();
  }

  function togglePin(note: Note) {
    const now = new Date().toISOString();
    const nextPinnedValue = !note.isPinned;

    setNotes((currentNotes) =>
      currentNotes.map((currentNote) => {
        if (currentNote.id !== note.id) {
          return currentNote;
        }

        return {
          ...currentNote,
          isPinned: nextPinnedValue,
          updatedAt: now,
          history: [
            ...currentNote.history,
            {
              id: createId(),
              action: nextPinnedValue
                ? "Запись закреплена"
                : "Запись снята с закрепления",
              createdAt: now,
            },
          ],
        };
      })
    );
  }

  function deleteNote(note: Note) {
    Alert.alert(
      "Удалить запись?",
      `Запись «${note.title}» будет удалена безвозвратно.`,
      [
        {
          text: "ОТМЕНА",
          style: "cancel",
        },
        {
          text: "УДАЛИТЬ",
          style: "destructive",
          onPress: () => {
            setNotes((currentNotes) =>
              currentNotes.filter((currentNote) => currentNote.id !== note.id)
            );
          },
        },
      ]
    );
  }

  function renderNote({ item }: { item: Note }) {
    const status = STATUS_META[item.status];

    return (
      <Pressable
        onPress={() => openNote(item)}
        style={({ pressed }) => [
          styles.noteCard,
          pressed && styles.noteCardPressed,
        ]}
      >
        <View style={styles.noteHeader}>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: status.background,
              },
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                {
                  color: status.color,
                },
              ]}
            >
              {status.label}
            </Text>
          </View>

          <Pressable
            hitSlop={12}
            onPress={() => togglePin(item)}
            style={styles.pinButton}
          >
            <Text style={[styles.pinText, item.isPinned && styles.pinTextActive]}>
              {item.isPinned ? "★" : "☆"}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.noteTitle} numberOfLines={1}>
          {item.title}
        </Text>

        <Text style={styles.noteContent} numberOfLines={2}>
          {item.content || "Нет содержания"}
        </Text>

        <View style={styles.noteFooter}>
          <Text style={styles.noteDate}>
            ОБНОВЛЕНО {formatDate(item.updatedAt)}
          </Text>

          <Pressable hitSlop={12} onPress={() => deleteNote(item)}>
            <Text style={styles.deleteText}>✕</Text>
          </Pressable>
        </View>
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />

      <View style={styles.container}>
        <View style={styles.appHeader}>
          <View>
            <Text style={styles.appSubtitle}>PERSONAL FIELD SYSTEM</Text>
            <Text style={styles.appTitle}>FIELDNOTE</Text>
          </View>

          <View style={styles.noteCounter}>
            <Text style={styles.noteCounterNumber}>{notes.length}</Text>
            <Text style={styles.noteCounterLabel}>ЗАПИСЕЙ</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.searchContainer}>
          <Text style={styles.searchSymbol}>⌕</Text>

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="ПОИСК ПО АРХИВУ"
            placeholderTextColor="#778167"
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
          />

          {search.length > 0 && (
            <Pressable onPress={() => setSearch("")}>
              <Text style={styles.clearSearchText}>✕</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.archiveHeader}>
          <Text style={styles.archiveTitle}>АРХИВ ЗАПИСЕЙ</Text>
          <Text style={styles.archiveCount}>
            {visibleNotes.length.toString().padStart(2, "0")}
          </Text>
        </View>

        <FlatList
          data={visibleNotes}
          keyExtractor={(item) => item.id}
          renderItem={renderNote}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={
            visibleNotes.length === 0 ? styles.emptyList : styles.notesList
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>▣</Text>
              <Text style={styles.emptyTitle}>АРХИВ ПУСТ</Text>
              <Text style={styles.emptyDescription}>
                Создай первую полевую запись.
              </Text>
            </View>
          }
        />

        <Pressable
          onPress={openNewNote}
          style={({ pressed }) => [styles.addButton, pressed && styles.buttonPressed]}
        >
          <Text style={styles.addButtonPlus}>+</Text>
          <Text style={styles.addButtonText}>НОВАЯ ЗАПИСЬ</Text>
        </Pressable>
      </View>

      <Modal
        visible={editorVisible}
        animationType="slide"
        onRequestClose={closeEditor}
      >
        <SafeAreaView style={styles.editorSafeArea}>
          <KeyboardAvoidingView
            style={styles.editorKeyboard}
            behavior={Platform.OS === "ios" ? "padding" : undefined}
          >
            <View style={styles.editorHeader}>
              <Pressable onPress={closeEditor}>
                <Text style={styles.backButton}>← НАЗАД</Text>
              </Pressable>

              <Pressable onPress={saveNote} style={styles.saveButton}>
                <Text style={styles.saveButtonText}>СОХРАНИТЬ</Text>
              </Pressable>
            </View>

            <View style={styles.divider} />

            {selectedNote && (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.editorContent}
              >
                <Text style={styles.fieldLabel}>НАЗВАНИЕ ОПЕРАЦИИ</Text>

                <TextInput
                  value={selectedNote.title}
                  onChangeText={(title) => updateSelectedNote({ title })}
                  placeholder="Например: План на сегодня"
                  placeholderTextColor="#6F795F"
                  style={styles.titleInput}
                  maxLength={80}
                />

                <Text style={styles.fieldLabel}>СТАТУС</Text>

                <View style={styles.statusOptions}>
                  {(Object.keys(STATUS_META) as NoteStatus[]).map((statusKey) => {
                    const status = STATUS_META[statusKey];
                    const isSelected = selectedNote.status === statusKey;

                    return (
                      <Pressable
                        key={statusKey}
                        onPress={() => updateSelectedNote({ status: statusKey })}
                        style={[
                          styles.statusOption,
                          isSelected && {
                            borderColor: status.color,
                            backgroundColor: status.background,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusOptionText,
                            isSelected && {
                              color: status.color,
                            },
                          ]}
                        >
                          {status.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() =>
                    updateSelectedNote({
                      isPinned: !selectedNote.isPinned,
                    })
                  }
                  style={[
                    styles.pinToggle,
                    selectedNote.isPinned && styles.pinToggleActive,
                  ]}
                >
                  <Text style={styles.pinToggleText}>
                    {selectedNote.isPinned
                      ? "★ ЗАПИСЬ ЗАКРЕПЛЕНА"
                      : "☆ ЗАКРЕПИТЬ ЗАПИСЬ"}
                  </Text>
                </Pressable>

                <Text style={styles.fieldLabel}>СОДЕРЖАНИЕ</Text>

                <TextInput
                  value={selectedNote.content}
                  onChangeText={(content) => updateSelectedNote({ content })}
                  placeholder="Введи текст полевой заметки..."
                  placeholderTextColor="#6F795F"
                  style={styles.contentInput}
                  multiline
                  textAlignVertical="top"
                />

                <View style={styles.historyContainer}>
                  <Text style={styles.historyTitle}>ЖУРНАЛ ИЗМЕНЕНИЙ</Text>

                  {selectedNote.history
                    .slice()
                    .reverse()
                    .slice(0, 5)
                    .map((historyItem) => (
                      <View key={historyItem.id} style={styles.historyRow}>
                        <Text style={styles.historyPoint}>•</Text>
                        <Text style={styles.historyText}>
                          {historyItem.action} —{" "}
                          {formatDate(historyItem.createdAt)}
                        </Text>
                      </View>
                    ))}
                </View>
              </ScrollView>
            )}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#10150D",
  },
  container: {
    flex: 1,
    paddingHorizontal: 18,
    backgroundColor: "#10150D",
  },
  appHeader: {
    paddingTop: 18,
    paddingBottom: 18,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  appSubtitle: {
    color: "#84906D",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.6,
  },
  appTitle: {
    marginTop: 3,
    color: "#E5EAD8",
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: 2,
  },
  noteCounter: {
    alignItems: "flex-end",
  },
  noteCounterNumber: {
    color: "#C4D991",
    fontSize: 27,
    fontWeight: "900",
  },
  noteCounterLabel: {
    color: "#788267",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  divider: {
    height: 1,
    backgroundColor: "#36412D",
  },
  searchContainer: {
    height: 48,
    marginTop: 16,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#3A4730",
    backgroundColor: "#171E13",
  },
  searchSymbol: {
    marginRight: 9,
    color: "#B2C28D",
    fontSize: 25,
  },
  searchInput: {
    flex: 1,
    color: "#E5EAD8",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  clearSearchText: {
    color: "#BBC5A8",
    fontSize: 16,
  },
  archiveHeader: {
    marginTop: 24,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  archiveTitle: {
    color: "#9CA88A",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.3,
  },
  archiveCount: {
    color: "#7B8669",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.3,
  },
  notesList: {
    gap: 10,
    paddingBottom: 100,
  },
  emptyList: {
    flexGrow: 1,
    paddingBottom: 100,
  },
  emptyState: {
    flex: 1,
    minHeight: 280,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyIcon: {
    color: "#68745A",
    fontSize: 42,
  },
  emptyTitle: {
    marginTop: 10,
    color: "#D7DECA",
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: 1.8,
  },
  emptyDescription: {
    marginTop: 8,
    color: "#818C70",
    fontSize: 13,
  },
  noteCard: {
    padding: 14,
    borderWidth: 1,
    borderColor: "#3A4730",
    backgroundColor: "#171E13",
  },
  noteCardPressed: {
    opacity: 0.7,
  },
  noteHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  pinButton: {
    paddingLeft: 16,
  },
  pinText: {
    color: "#778168",
    fontSize: 22,
  },
  pinTextActive: {
    color: "#E1D46D",
  },
  noteTitle: {
    marginTop: 12,
    color: "#E3E9D5",
    fontSize: 17,
    fontWeight: "900",
  },
  noteContent: {
    marginTop: 6,
    color: "#9EA991",
    fontSize: 13,
    lineHeight: 19,
  },
  noteFooter: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#2D3827",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  noteDate: {
    color: "#707B61",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.6,
  },
  deleteText: {
    color: "#C37769",
    fontSize: 16,
    fontWeight: "700",
  },
  addButton: {
    position: "absolute",
    right: 18,
    bottom: 18,
    height: 52,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#B8CC7D",
    borderWidth: 1,
    borderColor: "#D8EAA2",
    elevation: 8,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  addButtonPlus: {
    marginRight: 8,
    color: "#18200F",
    fontSize: 24,
    fontWeight: "900",
  },
  addButtonText: {
    color: "#18200F",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1,
  },
  editorSafeArea: {
    flex: 1,
    backgroundColor: "#10150D",
  },
  editorKeyboard: {
    flex: 1,
    paddingHorizontal: 18,
  },
  editorHeader: {
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    color: "#B1BE9A",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  saveButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: "#B8CC7D",
  },
  saveButtonText: {
    color: "#17200D",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.9,
  },
  editorContent: {
    paddingBottom: 35,
  },
  fieldLabel: {
    marginTop: 22,
    marginBottom: 8,
    color: "#8E9A79",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.3,
  },
  titleInput: {
    paddingVertical: 12,
    color: "#E5EAD8",
    fontSize: 21,
    fontWeight: "900",
    borderBottomWidth: 1,
    borderBottomColor: "#3A4730",
  },
  statusOptions: {
    flexDirection: "row",
    gap: 7,
  },
  statusOption: {
    flex: 1,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#3A4730",
    backgroundColor: "#171E13",
  },
  statusOptionText: {
    color: "#818C70",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 0.4,
  },
  pinToggle: {
    marginTop: 12,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#3A4730",
    backgroundColor: "#171E13",
  },
  pinToggleActive: {
    borderColor: "#A99E47",
    backgroundColor: "#40391B",
  },
  pinToggleText: {
    color: "#C2CDA5",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  contentInput: {
    minHeight: 210,
    padding: 14,
    color: "#DCE3CF",
    fontSize: 15,
    lineHeight: 23,
    borderWidth: 1,
    borderColor: "#3A4730",
    backgroundColor: "#171E13",
  },
  historyContainer: {
    marginTop: 22,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#36412D",
  },
  historyTitle: {
    marginBottom: 8,
    color: "#8E9A79",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.3,
  },
  historyRow: {
    paddingVertical: 4,
    flexDirection: "row",
  },
  historyPoint: {
    marginRight: 8,
    color: "#B8CC7D",
  },
  historyText: {
    flex: 1,
    color: "#7D886D",
    fontSize: 11,
    lineHeight: 16,
  },
});
