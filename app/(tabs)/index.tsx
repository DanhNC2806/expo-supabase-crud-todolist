import { supabase } from "@/lib/supabase";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

interface Todo {
  id: string;
  text: string;
  completed: boolean;
  created_at: string;
}

export default function HomeScreen() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  /**
   * Fetch all todos from Supabase
   * @param isRefreshing boolean to indicate pull-to-refresh
   */
  const fetchTodos = async (isRefreshing = false) => {
    if (isRefreshing) setRefreshing(true);
    else setLoading(true);

    const { data, error } = await supabase
      .from("todos")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error(error);
      Alert.alert("Error", "Failed to load todos");
    } else {
      setTodos(data || []);
    }
    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => {
    fetchTodos();

    /**
     * Real-time subscription to the todos table
     * Listens for INSERT, UPDATE, DELETE events and updates local state
     */
    const todosChannel = supabase
      .channel("public:todos")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "todos" },
        (payload) => {
          setTodos((current) => {
            const newNode = payload.new as Todo;
            const oldNode = payload.old as { id: string };

            switch (payload.eventType) {
              case "INSERT":
                // Prevent duplicate entries
                return current.some((t) => t.id === newNode.id)
                  ? current
                  : [newNode, ...current];
              case "UPDATE":
                return current.map((t) => (t.id === newNode.id ? newNode : t));
              case "DELETE":
                return current.filter((t) => t.id !== oldNode.id);
              default:
                return current;
            }
          });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(todosChannel);
    };
  }, []);

  /**
   * Create a new Todo item
   * Only text is required; created_at handled by Supabase
   */
  const createTodo = async () => {
    if (!inputText.trim()) return;

    const newTodoText = inputText.trim();
    setInputText(""); // Clear input immediately for better UX

    const { error } = await supabase
      .from("todos")
      .insert([{ text: newTodoText, completed: false }]);

    if (error) {
      console.error(error);
      Alert.alert("Error", "Failed to add todo");
    }
  };

  /**
   * Toggle todo completion status
   */
  const toggleTodo = async (id: string, completed: boolean) => {
    const { error } = await supabase
      .from("todos")
      .update({ completed: !completed })
      .eq("id", id);

    if (error) Alert.alert("Error", "Failed to update todo");
  };

  /**
   * Delete a Todo item
   */
  const deleteTodo = async (id: string) => {
    Alert.alert(
      "Confirm Delete",
      "Are you sure you want to delete this todo?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const { error } = await supabase
              .from("todos")
              .delete()
              .eq("id", id);
            if (error) Alert.alert("Error", "Failed to delete todo");
          },
        },
      ],
    );
  };

  /**
   * Render a single Todo item
   */
  const renderItem = ({ item }: { item: Todo }) => (
    <View style={styles.todoItem}>
      <TouchableOpacity
        style={styles.todoContent}
        onPress={() => toggleTodo(item.id, item.completed)}
      >
        <View
          style={[styles.checkbox, item.completed && styles.checkboxCompleted]}
        >
          {item.completed && <Text style={styles.checkmark}>✓</Text>}
        </View>
        <Text
          style={[styles.todoText, item.completed && styles.todoTextCompleted]}
        >
          {item.text}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.deleteButton}
        onPress={() => deleteTodo(item.id)}
      >
        <Text style={styles.deleteButtonText}>Delete</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Todos</Text>
      </View>

      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          placeholder="Add a new task..."
          placeholderTextColor="#999"
          value={inputText}
          onChangeText={setInputText}
          onSubmitEditing={createTodo}
        />
        <TouchableOpacity style={styles.addButton} onPress={createTodo}>
          <Text style={styles.addButtonText}>Add</Text>
        </TouchableOpacity>
      </View>

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      ) : (
        <FlatList
          data={todos}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchTodos(true)}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No tasks yet. Add one above!</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8F9FA", paddingHorizontal: 16 },
  header: { marginVertical: 20, alignItems: "flex-start" },
  title: { fontSize: 28, fontWeight: "bold", color: "#1A1A1A" },
  inputContainer: { flexDirection: "row", marginBottom: 20, gap: 10 },
  input: {
    flex: 1,
    height: 50,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 12,
    paddingHorizontal: 15,
    fontSize: 16,
    backgroundColor: "#FFF",
    color: "#000",
  },
  addButton: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 20,
    borderRadius: 12,
    justifyContent: "center",
  },
  addButtonText: { color: "#fff", fontWeight: "bold", fontSize: 16 },
  loadingContainer: { flex: 1, justifyContent: "center" },
  listContent: { paddingBottom: 20 },
  todoItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    marginBottom: 10,
    borderRadius: 12,
    backgroundColor: "#FFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  todoContent: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: "#007AFF",
    borderRadius: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  checkboxCompleted: { backgroundColor: "#007AFF" },
  checkmark: { color: "#fff", fontSize: 14, fontWeight: "bold" },
  todoText: { fontSize: 16, color: "#333", flex: 1 },
  todoTextCompleted: { textDecorationLine: "line-through", color: "#AAA" },
  deleteButton: { padding: 5 },
  deleteButtonText: { color: "#FF3B30", fontWeight: "600" },
  emptyContainer: { marginTop: 50, alignItems: "center" },
  emptyText: { color: "#999", fontSize: 16 },
});
