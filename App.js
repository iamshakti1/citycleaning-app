// App.js
// The staff app: enter your 4-digit PIN, pick today's site, tap in/out.
// The PIN identifies who you are (server-side, via /api/staff/verify-pin) —
// nobody can tap in as someone else without knowing their actual code.
// The geofence check itself still happens on the backend (server.js).

import { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity, ScrollView, Image,
  ActivityIndicator, SafeAreaView, StatusBar, TextInput,
} from 'react-native';
import { Picker } from '@react-native-picker/picker';
import * as Location from 'expo-location';

const API_BASE = 'https://citycleaning-backend.onrender.com';

export default function App() {
  const [siteList, setSiteList] = useState([]);
  const [selectedSite, setSelectedSite] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [log, setLog] = useState([]);

  useEffect(() => {
    loadSites();
  }, []);

  async function loadSites() {
    try {
      const res = await fetch(`${API_BASE}/api/sites`);
      const sites = await res.json();
      setSiteList(sites);
      if (sites.length) setSelectedSite(String(sites[0].id));
    } catch (e) {
      setResult({ ok: false, message: 'Could not reach the server. Check your internet connection.' });
    }
  }

  async function handleTap(action) {
    if (!selectedSite) return;
    if (!/^\d{4}$/.test(pin)) {
      setResult({ ok: false, message: 'Enter your 4-digit PIN first.' });
      return;
    }
    setLoading(true);
    setResult(null);

    // Step 1: confirm the PIN belongs to a real staff member.
    let staff;
    try {
      const pinRes = await fetch(`${API_BASE}/api/staff/verify-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const pinData = await pinRes.json();
      if (!pinRes.ok) {
        setLoading(false);
        setResult({ ok: false, message: pinData.error || 'PIN not recognised.' });
        return;
      }
      staff = pinData;
    } catch (e) {
      setLoading(false);
      setResult({ ok: false, message: 'Could not verify your PIN. Check your connection and try again.' });
      return;
    }

    // Step 2: get real GPS location.
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setLoading(false);
      setResult({ ok: false, message: 'Location permission is required to clock in or out.' });
      return;
    }

    try {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = position.coords;

      // Step 3: submit the tap — backend checks the geofence.
      const res = await fetch(`${API_BASE}/api/tap`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          staff_id: staff.id,
          site_id: Number(selectedSite),
          action,
          latitude,
          longitude,
        }),
      });
      const data = await res.json();
      const siteName = siteList.find((s) => s.id === Number(selectedSite))?.client_name || '';
      const now = new Date();
      const dateStr = now.toLocaleDateString('en-GB');
      const timeStr = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      const actionVerb = action === 'clock_in' ? 'checked in to' : 'checked out from';
      const message = data.accepted
        ? `${staff.name} (${staff.role}) has ${actionVerb} ${siteName} successfully at ${dateStr} ${timeStr}`
        : `${staff.name} (${staff.role}) — ${data.message}`;
      setResult({ ok: data.accepted, message });
      setLog((prev) => [{ action, staffName: staff.name, ...data, time: new Date().toLocaleTimeString() }, ...prev]);
      setPin('');
    } catch (e) {
      setResult({ ok: false, message: 'Something went wrong reaching the server. Try again.' });
    }
    setLoading(false);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />

      <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.card}>
          <Image source={require('./assets/logo-clean.png')} style={styles.bigLogo} resizeMode="contain" />
          <Text style={styles.siteHeading}>{selectedSite && siteList.length ? `Site: ${siteList.find((s) => String(s.id) === selectedSite)?.client_name || ''}` : 'CityClean London'}</Text>
          <Text style={styles.label}>Your PIN</Text>
          <TextInput
            style={styles.pinInput}
            value={pin}
            onChangeText={(t) => setPin(t.replace(/[^0-9]/g, '').slice(0, 4))}
            placeholder="••••"
            placeholderTextColor="#B0BAC4"
            keyboardType="number-pad"
            maxLength={4}
            secureTextEntry
          />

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
              disabled={loading || !selectedSite}
            >
              <Text style={styles.tapButtonText}>↑ Clock in</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tapButton, styles.clockOut]}
              onPress={() => handleTap('clock_out')}
              disabled={loading || !selectedSite}
            >
              <Text style={styles.tapButtonText}>↓ Clock out</Text>
            </TouchableOpacity>
          </View>

          {loading && <ActivityIndicator style={{ marginTop: 14 }} color="#1B6FC9" />}

          {result && (
            <View style={[styles.resultBox, result.ok ? styles.resultOk : styles.resultFail]}>
              <View style={styles.resultHeader}>
                <Text style={[styles.resultIcon, result.ok ? styles.resultTextOk : styles.resultTextFail]}>
                  {result.ok ? '✓' : '✕'}
                </Text>
                <Text style={[styles.resultLabel, result.ok ? styles.resultTextOk : styles.resultTextFail]}>
                  {result.ok ? 'Success' : 'Rejected'}
                </Text>
              </View>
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
              <Text style={styles.logText}>{entry.staffName} · {entry.action.replace('_', ' ')} · {entry.time}</Text>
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
  bigLogo: { width: 120, height: 120, alignSelf: 'center', marginBottom: 10 },
  siteHeading: { color: '#1B6FC9', fontSize: 18, fontWeight: '700', textAlign: 'center', marginBottom: 14 },
  body: { flex: 1, padding: 16, paddingTop: 32 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: '#E1E6EC', shadowColor: '#0F2A44', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 3 },
  cardTitle: { fontSize: 14, fontWeight: '700', marginBottom: 10, color: '#16222E' },
  label: { fontSize: 12, fontWeight: '700', color: '#5B6B7A', marginTop: 10, marginBottom: 4 },
  pinInput: {
    borderWidth: 1.5, borderColor: '#D6DEE6', borderRadius: 14, backgroundColor: '#fbfcfd',
    paddingVertical: 14, paddingHorizontal: 14, fontSize: 24, letterSpacing: 12,
    textAlign: 'center', color: '#16222E',
  },
  pickerWrap: { borderWidth: 1.5, borderColor: '#D6DEE6', borderRadius: 14, overflow: 'hidden', backgroundColor: '#fbfcfd' },
  buttonRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  tapButton: { flex: 1, paddingVertical: 18, borderRadius: 14, alignItems: 'center' },
  clockIn: { backgroundColor: '#1E8A5A' },
  clockOut: { backgroundColor: '#0F2A44' },
  tapButtonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  resultBox: { marginTop: 14, padding: 16, borderRadius: 12, borderWidth: 1 },
  resultOk: { backgroundColor: '#E5F6EE', borderColor: '#B7E4CC' },
  resultFail: { backgroundColor: '#FBEAE7', borderColor: '#F3C3BA' },
  resultHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  resultIcon: { fontSize: 18, fontWeight: '900', marginRight: 8 },
  resultLabel: { fontSize: 15, fontWeight: '800' },
  resultText: { fontSize: 14, lineHeight: 20 },
  resultTextOk: { color: '#1E8A5A' },
  resultTextFail: { color: '#C4392B' },
  logRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#E1E6EC' },
  logText: { fontSize: 12.5, color: '#16222E' },
  logStatus: { fontSize: 12, fontWeight: '700' },
  logOk: { color: '#1E8A5A' },
  logFail: { color: '#C4392B' },
  empty: { fontSize: 12.5, color: '#5B6B7A' },
});