import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, ActivityIndicator, Alert, Modal, TextInput, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useGlobalState } from '../context';

interface FAQ {
  id: number;
  question: string;
  answer: string;
}

export default function ManageFAQScreen() {
  const { serverIp } = useGlobalState();
  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => { fetchFaqs(); }, []);

  const fetchFaqs = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`http://${serverIp}:5000/api/faq`);
      const data = await response.json();
      if (data.success) setFaqs(data.data);
    } catch {
      Alert.alert("Error", "Gagal mengambil data FAQ");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!question.trim() || !answer.trim()) {
      Alert.alert("Error", "Pertanyaan dan Jawaban harus diisi");
      return;
    }
    const url = editingId
      ? `http://${serverIp}:5000/api/faq/edit/${editingId}`
      : `http://${serverIp}:5000/api/faq/add`;
    const method = editingId ? 'PUT' : 'POST';

    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, answer })
      });
      const data = await response.json();
      if (data.success) {
        setModalVisible(false);
        fetchFaqs();
      } else {
        Alert.alert("Error", data.message);
      }
    } catch {
      Alert.alert("Error", "Gagal menyimpan FAQ");
    }
  };

  const handleDelete = (id: number) => {
    Alert.alert("Hapus FAQ", "Yakin ingin menghapus FAQ ini?", [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus", style: "destructive",
        onPress: async () => {
          try {
            await fetch(`http://${serverIp}:5000/api/faq/delete/${id}`, { method: 'DELETE' });
            fetchFaqs();
          } catch {
            Alert.alert("Error", "Gagal menghapus");
          }
        }
      }
    ]);
  };

  const openAddModal = () => {
    setEditingId(null);
    setQuestion('');
    setAnswer('');
    setModalVisible(true);
  };

  const openEditModal = (faq: FAQ) => {
    setEditingId(faq.id);
    setQuestion(faq.question);
    setAnswer(faq.answer);
    setModalVisible(true);
  };

  const filteredFaqs = faqs.filter(f =>
    f.question.toLowerCase().includes(search.toLowerCase()) ||
    f.answer.toLowerCase().includes(search.toLowerCase())
  );

  const renderItem = ({ item }: { item: FAQ }) => (
    <View style={styles.card}>
      <Text style={styles.qText}>❓ {item.question}</Text>
      <Text style={styles.aText}>{item.answer}</Text>
      <View style={styles.actionRow}>
        <TouchableOpacity style={styles.editBtn} onPress={() => openEditModal(item)}>
          <Ionicons name="pencil" size={15} color="#34d399" />
          <Text style={styles.editText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item.id)}>
          <Ionicons name="trash" size={15} color="#f87171" />
          <Text style={styles.deleteText}>Hapus</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={18} color="rgba(255,255,255,0.3)" style={{ marginRight: 10 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Cari FAQ..."
          placeholderTextColor="rgba(255,255,255,0.25)"
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.3)" />
          </TouchableOpacity>
        )}
      </View>

      {/* Stats */}
      <View style={styles.statBar}>
        <Text style={styles.statText}>{filteredFaqs.length} FAQ ditemukan</Text>
      </View>

      {isLoading ? (
        <ActivityIndicator size="large" color="#059669" style={{ marginTop: 60 }} />
      ) : (
        <FlatList
          data={filteredFaqs}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="document-text-outline" size={40} color="rgba(255,255,255,0.15)" />
              <Text style={styles.emptyText}>Tidak ada FAQ ditemukan</Text>
            </View>
          }
        />
      )}

      {/* FAB */}
      <TouchableOpacity style={styles.fab} onPress={openAddModal}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Modal */}
      <Modal visible={isModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingId ? 'Edit FAQ' : 'Tambah FAQ Baru'}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color="rgba(255,255,255,0.6)" />
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Pertanyaan</Text>
            <TextInput
              style={styles.modalInput}
              value={question}
              onChangeText={setQuestion}
              placeholder="Contoh: Bagaimana cara buat KTP?"
              placeholderTextColor="rgba(255,255,255,0.25)"
              multiline
            />

            <Text style={styles.label}>Jawaban</Text>
            <TextInput
              style={[styles.modalInput, { height: 100, textAlignVertical: 'top' }]}
              value={answer}
              onChangeText={setAnswer}
              placeholder="Jawaban lengkap..."
              placeholderTextColor="rgba(255,255,255,0.25)"
              multiline
            />

            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
                <Text style={styles.saveBtnText}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a' },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    margin: 15,
    marginBottom: 8,
    paddingHorizontal: 14,
    height: 46,
  },
  searchInput: { flex: 1, color: '#f0fdf4', fontSize: 14 },
  statBar: { paddingHorizontal: 16, paddingBottom: 8 },
  statText: { color: 'rgba(255,255,255,0.3)', fontSize: 12 },
  listContent: { padding: 15, paddingTop: 5, paddingBottom: 90 },
  card: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
  },
  qText: { fontSize: 15, fontWeight: '600', color: '#f0fdf4', marginBottom: 8, lineHeight: 22 },
  aText: { fontSize: 13, color: 'rgba(255,255,255,0.5)', lineHeight: 20, marginBottom: 14 },
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', paddingTop: 10 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  editText: { color: '#34d399', fontSize: 13, fontWeight: '500' },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  deleteText: { color: '#f87171', fontSize: 13, fontWeight: '500' },
  fab: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#059669',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  empty: { alignItems: 'center', marginTop: 60, gap: 12 },
  emptyText: { color: 'rgba(255,255,255,0.2)', fontSize: 15 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#141414',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 24,
    paddingBottom: 40,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 19, fontWeight: '700', color: '#f0fdf4' },
  label: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.5)', marginBottom: 7, marginTop: 4 },
  modalInput: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 10,
    padding: 12,
    color: '#f0fdf4',
    fontSize: 14,
    marginBottom: 12,
  },
  modalBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 6 },
  cancelBtn: { paddingVertical: 11, paddingHorizontal: 20, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.06)' },
  cancelBtnText: { color: 'rgba(255,255,255,0.5)', fontWeight: '600' },
  saveBtn: { paddingVertical: 11, paddingHorizontal: 24, borderRadius: 10, backgroundColor: '#059669' },
  saveBtnText: { color: '#fff', fontWeight: '700' },
});
