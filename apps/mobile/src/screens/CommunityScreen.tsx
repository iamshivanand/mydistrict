import { useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, TextInput, Linking, StyleSheet } from "react-native";
import { api, getTokenSync } from "../api";
import { COLORS } from "../theme";

interface Notice {
  id: string;
  category: string;
  title: string;
  body: string;
  contactInfo?: string | null;
  district?: { name: string } | null;
}

interface Helpline {
  name: string;
  number: string;
  tag: string;
}

export function CommunityScreen({ onRequireLogin }: { onRequireLogin: () => void }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [helplines, setHelplines] = useState<Helpline[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [contact, setContact] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    try {
      const res = await api.get<{ notices: Notice[]; helplines: Helpline[] }>("/notices");
      setNotices(res.notices ?? []);
      setHelplines(res.helplines ?? []);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function postNotice() {
    if (!getTokenSync()) {
      onRequireLogin();
      return;
    }
    if (title.trim().length < 4 || body.trim().length < 8) {
      setMsg("Please enter a valid title and details.");
      return;
    }
    try {
      await api.post("/notices", {
        category: "ALERT",
        title: title.trim(),
        body: body.trim(),
        ...(contact.trim() ? { contactInfo: contact.trim() } : {}),
      });
      setTitle("");
      setBody("");
      setContact("");
      setMsg("Submitted for admin approval!");
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 28 }}>
      <View style={styles.card}>
        <Text style={styles.title}>24×7 District Helplines</Text>
        <View style={styles.helplineGrid}>
          {helplines.map((h) => (
            <TouchableOpacity key={h.number} style={styles.helplineChip} onPress={() => Linking.openURL(`tel:${h.number}`)}>
              <Text style={styles.helplineNum}>📞 {h.number}</Text>
              <Text style={styles.helplineName}>{h.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Post Community Alert</Text>
        {msg ? <Text style={styles.msg}>{msg}</Text> : null}
        <TextInput style={styles.input} placeholder="Title (e.g. Blood Needed / Power Cut)" value={title} onChangeText={setTitle} />
        <TextInput style={styles.input} placeholder="Details..." value={body} onChangeText={setBody} multiline />
        <TextInput style={styles.input} placeholder="Contact phone (optional)" value={contact} onChangeText={setContact} />
        <TouchableOpacity style={styles.btn} onPress={postNotice}>
          <Text style={styles.btnText}>Submit Notice</Text>
        </TouchableOpacity>
      </View>

      {notices.map((n) => (
        <View key={n.id} style={styles.card}>
          <Text style={styles.tag}>{n.category.replace("_", " ")}{n.district?.name ? ` · ${n.district.name}` : ""}</Text>
          <Text style={styles.noticeTitle}>{n.title}</Text>
          <Text style={styles.noticeBody}>{n.body}</Text>
          {n.contactInfo ? <Text style={styles.contact}>Contact: {n.contactInfo}</Text> : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg, padding: 14 },
  card: { backgroundColor: COLORS.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: "700", color: COLORS.ink, marginBottom: 10 },
  helplineGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  helplineChip: { backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.primaryBorder, borderRadius: 10, padding: 10, minWidth: "46%", flex: 1 },
  helplineNum: { fontSize: 15, fontWeight: "800", color: COLORS.primary },
  helplineName: { fontSize: 12, color: COLORS.ink2, marginTop: 2 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, marginBottom: 8, backgroundColor: COLORS.bg },
  btn: { backgroundColor: COLORS.primary, padding: 12, borderRadius: 10, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  msg: { color: COLORS.success, fontWeight: "600", marginBottom: 8 },
  tag: { fontSize: 11, fontWeight: "700", color: COLORS.teal, marginBottom: 4 },
  noticeTitle: { fontSize: 15, fontWeight: "700", color: COLORS.ink },
  noticeBody: { fontSize: 13.5, color: COLORS.ink2, marginTop: 4 },
  contact: { fontSize: 12.5, color: COLORS.primary, fontWeight: "600", marginTop: 6 },
});
