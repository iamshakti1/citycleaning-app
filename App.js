// App.js
// The staff app: pick who you are, pick today's site, tap in/out.
// The GPS check itself happens on the backend (server.js) — this app just
// reads the phone's location and sends it. That's important: a staff member
// editing this app's code couldn't fake their way past the check, because
// the real decision is made server-side.

import { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, ScrollView,
  ActivityIndicator, SafeAreaView, StatusBar,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import * as Location from 'expo-location';

// IMPORTANT: replace this with your own laptop's local network address.
// Run `ipconfig getifaddr en0` (Mac) or `ipconfig` (Windows) to find it.
// It will look something like 192.168.1.42 — "localhost" will NOT work here,
// because the phone is a different device from the laptop running the server.
const API_BASE = 'https://citycleaning-backend.onrender.com';

export default function App() {
  const [staffList, setStaffList] = useState([]);
  const [siteList, setSiteList] = useState([]);
  const [selectedStaff, setSelectedStaff] = useState('');
  const [selectedSite, setSelectedSite] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [log, setLog] = useState([]);

  useEffect(() => {
    loadStaffAndSites();
  }, []);

  async function loadStaffAndSites() {
    try {
      const [staffRes, sitesRes] = await Promise.all([
        fetch(`${API_BASE}/api/staff`),
        fetch(`${API_BASE}/api/sites`),
      ]);
      const staff = await staffRes.json();
      const sites = await sitesRes.json();
      setStaffList(staff);
      setSiteList(sites);
      if (staff.length) setSelectedStaff(String(staff[0].id));
      if (sites.length) setSelectedSite(String(sites[0].id));
    } catch (e) {
      setResult({ ok: false, message: `Could not reach the server. Check API_BASE is your laptop's IP and both devices are on the same WiFi.` });
    }
  }

  async function handleTap(action) {
    if (!selectedStaff || !selectedSite) return;
    setLoading(true);
    setResult(null);

    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setLoading(false);
      setResult({ ok: false, message: 'Location permission is required to clock in or out.' });
      return;
    }

    try {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = position.coords;

      const res = await fetch(`${API_BASE}/api/tap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staff_id: Number(selectedStaff),
          site_id: Number(selectedSite),
          action,
          latitude,
          longitude,
        }),
      });
      const data = await res.json();
      setResult({ ok: data.accepted, message: data.message });
      setLog((prev) => [{ action, ...data, time: new Date().toLocaleTimeString() }, ...prev]);
    } catch (e) {
      setResult({ ok: false, message: 'Something went wrong reaching the server. Try again.' });
    }
    setLoading(false);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>CityClean London</Text>
        <Text style={styles.headerSub}>Tap in / tap out</Text>
      </View>

      <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.card}>
          <Text style={styles.label}>Staff member</Text>
          <View style={styles.pickerWrap}>
            <Picker selectedValue={selectedStaff} onValueChange={setSelectedStaff}>
              {staffList.length === 0 && <Picker.Item label="Add staff in the admin dashboard first" value="" />}
              {staffList.map((s) => (
                <Picker.Item key={s.id} label={`${s.name} — ${s.role}`} value={String(s.id)} />
              ))}
            </Picker>
          </View>

          <Text style={styles.label}>Today's site</Text>
          <View style={styles.pickerWrap}>
            <Picker selectedValue={selectedSite} onValueChange={setSelectedSite}>
              {siteList.length === 0 && <Picker.Item label="Add a site in the admin dashboard first" value="" />}
              {siteList.map((s) => (
                <Picker.Item key={s.id} label={s.client_name} value={String(s.id)} />
              ))}
            </Picker>
          </View>

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={[styles.tapButton, styles.clockIn]}
              onPress={() => handleTap('clock_in')}
              disabled={loading || !selectedStaff || !selectedSite}
            >
              <Text style={styles.tapButtonText}>Clock in</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tapButton, styles.clockOut]}
              onPress={() => handleTap('clock_out')}
              disabled={loading || !selectedStaff || !selectedSite}
            >
              <Text style={styles.tapButtonText}>Clock out</Text>
            </TouchableOpacity>
          </View>

          {loading && <ActivityIndicator style={{ marginTop: 14 }} color="#1B6FC9" />}

          {result && (
            <View style={[styles.resultBox, result.ok ? styles.resultOk : styles.resultFail]}>
              <Text style={[styles.resultText, result.ok ? styles.resultTextOk : styles.resultTextFail]}>
                {result.message}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>This session's activity</Text>
          {log.length === 0 && <Text style={styles.empty}>Nothing yet</Text>}
          {log.map((entry, i) => (
            <View key={i} style={styles.logRow}>
              <Text style={styles.logText}>{entry.action.replace('_', ' ')} · {entry.time}</Text>
              <Text style={[styles.logStatus, entry.accepted ? styles.logOk : styles.logFail]}>
                {entry.accepted ? 'Accepted' : 'Rejected'}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F7FA' },
  header: { backgroundColor: '#0F2A44', padding: 20, paddingTop: 12 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  headerSub: { color: '#AFC6DE', fontSize: 13, marginTop: 2 },
  body: { flex: 1, padding: 16 },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#E1E6EC' },
  cardTitle: { fontSize: 14, fontWeight: '700', marginBottom: 10, color: '#16222E' },
  label: { fontSize: 12, fontWeight: '700', color: '#5B6B7A', marginTop: 10, marginBottom: 4 },
  pickerWrap: { borderWidth: 1, borderColor: '#E1E6EC', borderRadius: 9, overflow: 'hidden', backgroundColor: '#fbfcfd' },
  buttonRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  tapButton: { flex: 1, paddingVertical: 18, borderRadius: 14, alignItems: 'center' },
  clockIn: { backgroundColor: '#1E8A5A' },
  clockOut: { backgroundColor: '#0F2A44' },
  tapButtonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  resultBox: { marginTop: 14, padding: 12, borderRadius: 10 },
  resultOk: { backgroundColor: '#E5F6EE' },
  resultFail: { backgroundColor: '#FBEAE7' },
  resultText: { fontSize: 13.5 },
  resultTextOk: { color: '#1E8A5A' },
  resultTextFail: { color: '#C4392B' },
  logRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#E1E6EC' },
  logText: { fontSize: 12.5, color: '#16222E' },
  logStatus: { fontSize: 12, fontWeight: '700' },
  logOk: { color: '#1E8A5A' },
  logFail: { color: '#C4392B' },
  empty: { fontSize: 12.5, color: '#5B6B7A' },
});