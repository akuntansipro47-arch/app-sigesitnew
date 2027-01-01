import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import * as XLSX from 'xlsx'
import './App.css'
import { supabase, supabaseConfigured, isDemoSessionActive, clearDemoDeviceCache } from './lib/supabase'
import { DEMO_ABJ_SHEET_CSV, DEMO_DBD_SHEET_CSV } from './lib/demo/demoSeed'
import { exportToExcel } from './utils/exportExcel'
import { loadSettings, saveSettings, DEFAULT_SETTINGS, themes, getThemeById, type AppSettings, type ThemeId, type Language } from './utils/settings'
import { canAccessModule, getDefaultModuleAccess, MODULES, ROLE_LABELS } from './lib/auth'
import { markAllChangelogSeen, readSeenChangelogId, unseenChangelogEntries, type ChangelogEntry } from './lib/changelog'
import { UPDATE_AVAILABLE_EVENT, checkOutdatedBuild, reloadToLatestBuild } from './lib/pwa'

type View = 'beranda' | 'entry' | 'wilayah' | 'pengguna' | 'profile' | 'lokasi' | 'pangan' | 'uji_air' | 'uji_udara' | 'group_tpp' | 'posyandu' | 'ckg_posyandu' | 'pemetaan' | 'laporan' | 'laporan_dbd' | 'settings'
type RegionLevel = 'kelurahan' | 'rw' | 'rt'
type Region = { id: string; name: string; code?: string; kelurahanId?: string; rwId?: string }
// Ambil angka dari nama wilayah, toleran terhadap format "01", "1", "RW 01", "RT 2".
function extractRegionNumber(name?: string): number | null {
  if (!name) return null
  const match = name.match(/\d+/)
  return match ? Number.parseInt(match[0], 10) : null
}
type UserRole = 'super_admin' | 'admin' | 'kader'
type ModuleAccess = { entry: boolean; wilayah: boolean; pengguna: boolean; lokasi: boolean; uji_air: boolean; uji_udara: boolean; pangan: boolean; group_tpp: boolean; posyandu: boolean; posyandu_master: boolean; ckg_posyandu: boolean; pemetaan: boolean }
type UserProfile = {
  id: string
  fullName: string
  username: string
  nik: string
  phone: string
  email: string | null
  role: UserRole
  kelurahanId?: string
  rwId?: string
  rtId?: string
  // Kader boleh memegang lebih dari satu RT dalam satu RW & kelurahan sama.
  rtIds?: string[]
  isActive: boolean
  moduleAccess: ModuleAccess
  isTempPassword?: boolean
  lastPassword?: string | null
}
type ProfileRow = { id: string; full_name: string; username: string; nik: string; phone: string; email: string | null; role: UserRole; kelurahan_id: string | null; rw_id: string | null; rt_id: string | null; rt_ids: string[] | null; is_active: boolean; module_access: Partial<ModuleAccess> | null; is_temp_password: boolean | null; last_password: string | null }

// Location module types
type Location = {
  id: string
  name: string
  code?: string
  address?: string
  kelurahanId?: string
  rwId?: string
  rtId?: string
  latitude?: number
  longitude?: number
  description?: string
}

type LocationRow = { id: string; name: string; code: string | null; address: string | null; kelurahan_id: string | null; rw_id: string | null; rt_id: string | null; latitude: number | null; longitude: number | null; description: string | null }

// Water Quality Test types
type WaterQualityTest = {
  id: string
  locationId: string
  testDate: string
  officerId: string
  waterTemperatureValue?: number | string
  waterTemperatureUnit: 'K' | 'C' | 'F' | 'R'
  airTemperatureValue?: number | string
  airTemperatureUnit: 'K' | 'C' | 'F' | 'R'
  tdsValue?: number | string
  turbidityValue?: number | string
  colorValue?: string
  odorValue?: string
  phValue?: number | string
  nitriteValue?: number | string
  nitrateValue?: number | string
  chromiumValue?: number | string
  ironValue?: number | string
  manganeseValue?: number | string
  chlorineValue?: number | string
  fluorideValue?: number | string
  aluminumValue?: number | string
  eColiValue?: number | string
  coliformValue?: number | string
  notes?: string
}

type WaterQualityTestRow = { id: string; location_id: string; test_date: string; officer_id: string; water_temperature_value: number | string | null; water_temperature_unit: string; air_temperature_value: number | string | null; air_temperature_unit: string; tds_value: number | string | null; turbidity_value: number | string | null; color_value: string | null; odor_value: string | null; ph_value: number | string | null; nitrite_value: number | string | null; nitrate_value: number | string | null; chromium_value: number | string | null; iron_value: number | string | null; manganese_value: number | string | null; chlorine_value: number | string | null; fluoride_value: number | string | null; aluminum_value: number | string | null; e_coli_value: number | string | null; coliform_value: number | string | null; notes: string | null }

// Air Quality Test types
type AirQualityTest = {
  id: string
  locationId: string
  testDate: string
  officerId: string
  temperature1?: number
  temperature2?: number
  temperature3?: number
  temperatureUnit: 'K' | 'C' | 'F' | 'R'
  humidity1?: number
  humidity2?: number
  humidity3?: number
  noise1?: number
  noise2?: number
  noise3?: number
  lighting1?: number
  lighting2?: number
  lighting3?: number
  pm25_1?: number
  pm25_2?: number
  pm25_3?: number
  pm10_1?: number
  pm10_2?: number
  pm10_3?: number
  ventilationRate1?: number
  ventilationRate2?: number
  ventilationRate3?: number
  notes?: string
}

type AirQualityTestRow = { id: string; location_id: string; test_date: string; officer_id: string; temperature_1: number | null; temperature_2: number | null; temperature_3: number | null; temperature_unit: string; humidity_1: number | null; humidity_2: number | null; humidity_3: number | null; noise_1: number | null; noise_2: number | null; noise_3: number | null; lighting_1: number | null; lighting_2: number | null; lighting_3: number | null; pm25_1: number | null; pm25_2: number | null; pm25_3: number | null; pm10_1: number | null; pm10_2: number | null; pm10_3: number | null; ventilation_rate_1: number | null; ventilation_rate_2: number | null; ventilation_rate_3: number | null; notes: string | null }

// Food Inspection types
type FoodInspectionSample = {
  nama_makanan: string
  boraks: 'Positif' | 'Negatif' | ''
  formalin: 'Positif' | 'Negatif' | ''
  rodaminB: 'Positif' | 'Negatif' | ''
  metanilYellow: 'Positif' | 'Negatif' | ''
  eColi: 'Positif' | 'Negatif' | ''
  remarks: string
}

type FoodInspectionResult = {
  id: string
  entryNumber: number
  entryDate: string
  entryDay?: string
  jenisTppId?: string
  address?: string
  kelurahanId?: string
  rwId?: string
  rtId?: string
  penanggungJawab?: string
  phone?: string
  hasilIkl: 'MMS' | 'TMS' | ''
  samples: FoodInspectionSample[]
  officerId: string
  createdAt?: string
  updatedAt?: string
  overallStatus?: 'Lulus' | 'Tidak Lulus / Perlu tindak lanjut'
}

type FoodInspectionResultRow = {
  id: string
  entry_number: number
  entry_date: string
  entry_day: string | null
  jenis_tpp_id: string | null
  address: string | null
  kelurahan_id: string | null
  rw_id: string | null
  rt_id: string | null
  penanggung_jawab: string | null
  phone: string | null
  hasil_ikl: string | null
  e_coli_result: string | null
  samples: any[] | null
  officer_id: string
  created_at: string
  updated_at: string
}

type GroupTpp = {
  id: string
  name: string
}

// PKM Info types
type PKMInfo = {
  id: string
  namaPkm: string
  alamatPkm: string
  noTelepon: string
  penanggungJawab: string
  website?: string
  instagram?: string
  facebook?: string
  twitter?: string
  logoUrl?: string
  logoStoragePath?: string
}

type PKMInfoRow = { id: string; nama_pkm: string; alamat_pkm: string; no_telepon: string; penanggung_jawab: string; website: string | null; instagram: string | null; facebook: string | null; twitter: string | null; logo_url: string | null; logo_storage_path: string | null }

// Entry module types
type FamilyCard = {
  id: string
  entryId: string
  kkSequence: number
  kkNumber: string
  nikKepalaKeluarga: string
  kepalaKeluarga: string
  address: string
  totalJiwa: number
  jiwaMenetap: number
  jambanCount: number
}

type QuestionnaireResponse = {
  id: string
  familyCardId: string
  pillar: string
  questionCode: string
  answer: boolean
}

type Entry = {
  id: string
  entryNumber: number
  entryDate: string
  officerId: string
  kelurahanId: string
  rwId: string
  rtId: string
  familyCards: FamilyCard[]
  questionnaireResponses: QuestionnaireResponse[]
}

// Riwayat update per baris Entry Data. Diisi otomatis oleh database (trigger
// AFTER UPDATE pada entries / family_cards / questionnaire_responses) berisi
// kolom apa yang berubah, nilai lama -> baru, kapan, dan oleh siapa.
type EntryUpdateLog = {
  id: string
  entryId: string
  sourceTable: string // 'entries' | 'family_cards' | 'questionnaire_responses'
  changed: Record<string, { old?: unknown; new?: unknown }>
  context: Record<string, unknown> | null
  changedBy: string | null
  changedByName: string | null
  createdAt: string
}

// Label kolom supaya "bagian yang diupdate" terbaca manusia (bukan nama kolom DB).
const ENTRY_UPDATE_FIELD_LABELS: Record<string, string> = {
  entry_number: 'Nomor Entry',
  entry_date: 'Tanggal Entry',
  officer_id: 'Petugas / Penginput',
  created_by: 'Pembuat Data',
  kelurahan_id: 'Kelurahan',
  rw_id: 'RW',
  rt_id: 'RT',
  kk_sequence: 'Urutan KK',
  kk_number: 'Nomor KK',
  nik_kepala_keluarga: 'NIK Kepala Keluarga',
  kepala_keluarga: 'Nama Kepala Keluarga',
  address: 'Alamat',
  total_jiwa: 'Total Jiwa',
  jiwa_menetap: 'Jiwa Menetap',
  jamban_count: 'Jumlah Jamban',
  answer: 'Jawaban',
}

// Questionnaire definitions
type Question = {
  code: string
  text: string
}

const questionnaireData: Record<string, Question[]> = {
  fasilitas_jamban: [
    { code: 'bab_di_jamban', text: 'Buang Air Besar di Jamban' },
    { code: 'jamban_milik_sendiri', text: 'Jamban Milik Sendiri' },
    { code: 'kloset_leher_angsa', text: 'Kloset Leher Angsa' },
  ],
  jamban: [
    { code: 'septik_sedot_3_5_tahun', text: 'Tangki septik disedot setidaknya sekali dalam 3-5 tahun terakhir' },
    { code: 'septik_sedot_5_tahun', text: 'Tangki septik yang tidak pernah disedot, atau disedot > dari 5 tahun terakhir' },
    { code: 'cubluk_lubang_tanah', text: 'Cubluk / Lubang Tanah' },
    { code: 'buang_ke_drainase', text: 'Dibuang langsung ke drainase' },
  ],
  ctps: [
    { code: 'sarana_ctps', text: 'Memiliki Sarana CTPS' },
    { code: 'air_mengalir', text: 'Memiliki Air Mengalir' },
    { code: 'sabun', text: 'Memiliki Sabun' },
    { code: 'praktek_ctps', text: 'Mampu praktek CTPS' },
    { code: 'ctps_sebelum_makan', text: 'CTPS sebelum makan' },
    { code: 'ctps_setelah_makan', text: 'CTPS setelah makan' },
    { code: 'ctps_sebelum_mengolah_pangan', text: 'CTPS sebelum mengolah pangan' },
    { code: 'ctps_sebelum_menyusui', text: 'CTPS sebelum menyusui' },
    { code: 'ctps_setelah_bab', text: 'CTPS setelah BAB' },
  ],
  sumber_air: [
    { code: 'perpipaan', text: 'Layak : Perpipaan' },
    { code: 'kran_umum', text: 'Layak : Kran Umum' },
    { code: 'sumur_gali_terlindung', text: 'Layak : Sumur Gali Terlindung (SG)' },
    { code: 'sumur_gali_pompa', text: 'Layak : Sumur Gali dengan Pompa (SGL)' },
    { code: 'sumur_bor_pompa', text: 'Layak : Sumur Bor dengan Pompa (SPL)' },
    { code: 'mata_air_terlindung', text: 'Layak : Mata Air Terlindung' },
    { code: 'air_hujan', text: 'Layak : Air Hujan' },
    { code: 'sungai_tidak_terlindung', text: 'Tidak Layak : Sumur Gali Tidak Terlindungi (timba/terbuka)' },
    { code: 'air_diolah', text: 'Air diolah/Dimasak' },
    { code: 'air_keruh_diendapkan', text: 'Air baku keruh diendapkan/disaring' },
    { code: 'air_disimpan_tertutup', text: 'Air disimpan tertutup' },
    { code: 'makanan_tertutup', text: 'Makanan tertutup' },
    { code: 'pisah_b3', text: 'Pisah dari B3' },
    { code: '5_kunci_pangan', text: 'Terapkan 5 kunci Pangan' },
  ],
  sampah: [
    { code: 'sampah_tidak_berserakan', text: 'Sampah tidak berserakan' },
    { code: 'tempat_sampah_tertutup', text: 'Tempat sampah tertutup' },
    { code: 'sampah_diolah_aman', text: 'Sampah diolah aman' },
    { code: 'sampah_dipilah', text: 'Sampah dipilah' },
  ],
  limbah: [
    { code: 'tidak_genangan_limbah', text: 'Tidak ada genangan limbah' },
    { code: 'saluran_limbah_kedap', text: 'Saluran limbah kedap' },
    { code: 'resapan_ipal', text: 'Ada resapan /IPAL' },
  ],
  pkurt: [
    { code: 'jendela_kamar_dibuka', text: 'Jendela kamar dibuka' },
    { code: 'jendela_ruang_keluarga_dibuka', text: 'Jendela ruang keluarga dibuka' },
    { code: 'ventilasi', text: 'Ada Ventilasi' },
    { code: 'lubang_asap_dapur', text: 'Ada lubang asap dapur' },
    { code: 'cahaya_alami', text: 'Ada Cahaya alami' },
    { code: 'tidak_merokok', text: 'Tidak merokok dirumah' },
  ],
}

function mapProfileRow(row: ProfileRow): UserProfile {
  return {
    id: row.id, fullName: row.full_name, username: row.username, nik: row.nik, phone: row.phone, email: row.email,
    role: row.role, kelurahanId: row.kelurahan_id ?? undefined, rwId: row.rw_id ?? undefined, rtId: row.rt_id ?? undefined,
    rtIds: row.rt_ids?.length ? row.rt_ids : row.rt_id ? [row.rt_id] : [],
    isActive: row.is_active,
    moduleAccess: { ...getDefaultModuleAccess(row.role), ...row.module_access },
    isTempPassword: row.is_temp_password ?? false,
    lastPassword: row.last_password ?? null,
  }
}

function mapLocationRow(row: LocationRow): Location {
  return {
    id: row.id,
    name: row.name,
    code: row.code ?? undefined,
    address: row.address ?? undefined,
    kelurahanId: row.kelurahan_id ?? undefined,
    rwId: row.rw_id ?? undefined,
    rtId: row.rt_id ?? undefined,
    latitude: row.latitude ?? undefined,
    longitude: row.longitude ?? undefined,
    description: row.description ?? undefined,
  }
}

function mapWaterQualityTestRow(row: WaterQualityTestRow): WaterQualityTest {
  return {
    id: row.id,
    locationId: row.location_id,
    testDate: row.test_date,
    officerId: row.officer_id,
    // Handle both new and old column structure for backward compatibility
    waterTemperatureValue: row.water_temperature_value ?? (row as any).temperature_value ?? undefined,
    waterTemperatureUnit: (row.water_temperature_unit ?? (row as any).temperature_unit ?? 'C') as 'K' | 'C' | 'F' | 'R',
    airTemperatureValue: row.air_temperature_value ?? undefined,
    airTemperatureUnit: (row.air_temperature_unit ?? 'C') as 'K' | 'C' | 'F' | 'R',
    tdsValue: row.tds_value ?? undefined,
    turbidityValue: row.turbidity_value ?? undefined,
    colorValue: row.color_value ?? undefined,
    odorValue: row.odor_value ?? undefined,
    phValue: row.ph_value ?? undefined,
    nitriteValue: row.nitrite_value ?? undefined,
    nitrateValue: row.nitrate_value ?? undefined,
    chromiumValue: row.chromium_value ?? undefined,
    ironValue: row.iron_value ?? undefined,
    manganeseValue: row.manganese_value ?? undefined,
    chlorineValue: row.chlorine_value ?? undefined,
    fluorideValue: row.fluoride_value ?? undefined,
    aluminumValue: row.aluminum_value ?? undefined,
    eColiValue: row.e_coli_value ?? undefined,
    coliformValue: row.coliform_value ?? undefined,
    notes: row.notes ?? undefined,
  }
}

// Aturan baru: kolom entry Uji Air hanya boleh berisi angka atau simbol matematika:
// <, >, =, +, -, /, koma, titik
// Catatan dikecualikan (bebas).
const ujiAirEntryPattern = /^[0-9<>=+\-\/,.]*$/

function isEmptyUjiAirValue(value: unknown) {
  return value === null || value === undefined || value === ''
}

function isUjiAirValueValid(input: string, _mode: 'partial' | 'final') {
  // mode tetap dipertahankan agar pemanggil lama tidak error,
  // namun aturan validasinya sekarang sama untuk partial/final.
  const next = input.replace(/\s+/g, '')
  if (next === '') return true
  return ujiAirEntryPattern.test(next)
}

function toDbTextValue(input: string) {
  const trimmed = input.trim()
  return trimmed === '' ? null : trimmed
}

function toDbUjiAirValue(input: string): string | null {
  const trimmed = input.trim()
  if (trimmed === '') return null
  // Simpan apa adanya agar tampilan tabel bisa benar-benar sama seperti input user
  // (misalnya: "001", "<", ">/", dsb).
  return trimmed
}

function formatWaterValue(value: number | string | null | undefined, unit?: string) {
  // Rule tampilan: kosong/null -> tampilkan "-" (akan di-highlight via class uji-empty-cell)
  if (isEmptyUjiAirValue(value)) return '-'
  const text = typeof value === 'number' ? String(value) : String(value).trim()
  if (text === '') return '-'
  return unit ? `${text} ${unit}` : text
}

function isEmptyUjiUdaraValue(value: number | undefined) {
  return value === undefined
}

function hasEmptyUjiUdaraValues(values: Array<number | undefined>) {
  return values.some(isEmptyUjiUdaraValue)
}

// Nilai uji udara adalah numerik opsional. Terima koma desimal ala Indonesia
// ("25,5" -> 25.5), tolak teks non-numerik agar tidak lolos jadi NaN ke DB.
function parseUjiUdaraNumber(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const normalized = trimmed.replace(/,/g, '.')
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(normalized)) return 'invalid'
  const num = Number(normalized)
  return Number.isFinite(num) ? num : 'invalid'
}

function formatUjiUdaraValues(values: Array<number | undefined>): ReactNode {
  return values.map((value, index) => (
    <span key={index}>
      {index > 0 && '/'}
      {isEmptyUjiUdaraValue(value)
        ? <span className="uji-udara-empty-value">-</span>
        : value}
    </span>
  ))
}

function mapAirQualityTestRow(row: AirQualityTestRow): AirQualityTest {
  return {
    id: row.id,
    locationId: row.location_id,
    testDate: row.test_date,
    officerId: row.officer_id,
    temperature1: row.temperature_1 ?? undefined,
    temperature2: row.temperature_2 ?? undefined,
    temperature3: row.temperature_3 ?? undefined,
    temperatureUnit: row.temperature_unit as 'K' | 'C' | 'F' | 'R',
    humidity1: row.humidity_1 ?? undefined,
    humidity2: row.humidity_2 ?? undefined,
    humidity3: row.humidity_3 ?? undefined,
    noise1: row.noise_1 ?? undefined,
    noise2: row.noise_2 ?? undefined,
    noise3: row.noise_3 ?? undefined,
    lighting1: row.lighting_1 ?? undefined,
    lighting2: row.lighting_2 ?? undefined,
    lighting3: row.lighting_3 ?? undefined,
    pm25_1: row.pm25_1 ?? undefined,
    pm25_2: row.pm25_2 ?? undefined,
    pm25_3: row.pm25_3 ?? undefined,
    pm10_1: row.pm10_1 ?? undefined,
    pm10_2: row.pm10_2 ?? undefined,
    pm10_3: row.pm10_3 ?? undefined,
    ventilationRate1: row.ventilation_rate_1 ?? undefined,
    ventilationRate2: row.ventilation_rate_2 ?? undefined,
    ventilationRate3: row.ventilation_rate_3 ?? undefined,
    notes: row.notes ?? undefined,
  }
}

function mapFoodInspectionRow(row: FoodInspectionResultRow): FoodInspectionResult {
  const rawSamples = row.samples && Array.isArray(row.samples) ? row.samples : []
  const samples: FoodInspectionSample[] = rawSamples.map((s: any) => ({
    nama_makanan: String(s?.nama_makanan ?? s?.jenis_makanan ?? s?.nama ?? ''),
    boraks: (s?.boraks ?? '') as 'Positif' | 'Negatif' | '',
    formalin: (s?.formalin ?? '') as 'Positif' | 'Negatif' | '',
    rodaminB: (s?.rodamin_b ?? s?.rodaminB ?? '') as 'Positif' | 'Negatif' | '',
    metanilYellow: (s?.metanil_yellow ?? s?.metanilYellow ?? '') as 'Positif' | 'Negatif' | '',
    eColi: (s?.e_coli ?? s?.eColi ?? '') as 'Positif' | 'Negatif' | '',
    remarks: String(s?.remarks ?? s?.keterangan ?? ''),
  }))

  if (samples.length === 0 && row.e_coli_result) {
    samples.push({
      nama_makanan: '',
      boraks: '',
      formalin: '',
      rodaminB: '',
      metanilYellow: '',
      eColi: row.e_coli_result as 'Positif' | 'Negatif' | '',
      remarks: '',
    })
  } else if (samples.length > 0 && !samples[0].eColi && row.e_coli_result) {
    samples[0].eColi = row.e_coli_result as 'Positif' | 'Negatif' | ''
  }

  const hasPositive = samples.some(s =>
    s.boraks === 'Positif' || s.formalin === 'Positif' ||
    s.rodaminB === 'Positif' || s.metanilYellow === 'Positif' || s.eColi === 'Positif'
  )
  const overallStatus = hasPositive ? 'Tidak Lulus / Perlu tindak lanjut' : 'Lulus'

  return {
    id: row.id,
    entryNumber: row.entry_number,
    entryDate: row.entry_date,
    entryDay: row.entry_day ?? undefined,
    jenisTppId: row.jenis_tpp_id ?? undefined,
    address: row.address ?? undefined,
    kelurahanId: row.kelurahan_id ?? undefined,
    rwId: row.rw_id ?? undefined,
    rtId: row.rt_id ?? undefined,
    penanggungJawab: row.penanggung_jawab ?? undefined,
    phone: row.phone ?? undefined,
    hasilIkl: (row.hasil_ikl ?? '') as 'MMS' | 'TMS' | '',
    samples,
    officerId: row.officer_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    overallStatus,
  }
}

function mapPKMInfoRow(row: PKMInfoRow): PKMInfo {
  return {
    id: row.id,
    namaPkm: row.nama_pkm,
    alamatPkm: row.alamat_pkm,
    noTelepon: row.no_telepon,
    penanggungJawab: row.penanggung_jawab,
    website: row.website ?? undefined,
    instagram: row.instagram ?? undefined,
    facebook: row.facebook ?? undefined,
    twitter: row.twitter ?? undefined,
    logoUrl: row.logo_url ?? undefined,
    logoStoragePath: row.logo_storage_path ?? undefined,
  }
}

async function getFunctionErrorMessage(error: unknown): Promise<string | null> {
  if (error && typeof error === 'object' && 'context' in error) {
    const context = error.context
    if (!context || typeof context !== 'object' || !('json' in context) || typeof context.json !== 'function') {
      return error instanceof Error ? error.message : null
    }
    try {
      const response = context as { clone?: () => { json: () => Promise<unknown> }; json: () => Promise<unknown> }
      const body = await (response.clone ? response.clone().json() : response.json()) as { error?: unknown }
      if (typeof body.error === 'string') return body.error
    } catch {
      // The function did not return a JSON error body.
    }
  }
  return error instanceof Error ? error.message : null
}

// --- Penanganan sesi untuk edge function admin-users -------------------------
// Pesan "Tidak terautentikasi" berasal dari fungsi ketika JWT yang dikirim tidak
// valid/kedaluwarsa. Sering terjadi karena token 1 jam kedaluwarsa sementara
// refresh token belum sempat (atau gagal) diperbarui. Kita refresh proaktif,
// serialize agar tidak balapan, dan beri pesan yang jelas bila refresh gagal.

function getFunctionStatus(error: unknown): number | null {
  if (error && typeof error === 'object' && 'context' in error) {
    const context = (error as { context?: unknown }).context
    if (context && typeof context === 'object' && 'status' in context) {
      const status = (context as { status?: unknown }).status
      if (typeof status === 'number') return status
    }
  }
  return null
}

/** Sisa umur access token (detik) dari klaim `exp`; null bila tidak bisa dibaca. */
function tokenSecondsLeft(token: string): number | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number }
    return typeof claims.exp === 'number' ? claims.exp - Math.floor(Date.now() / 1000) : null
  } catch {
    return null
  }
}

const SESSION_HELP = 'Sesi login Anda sudah tidak berlaku. Silakan klik "Keluar" lalu masuk kembali.'

// Logout otomatis bila tidak ada aktivitas pengguna selama 7 menit.
// Waktu aktivitas terakhir disimpan di localStorage agar tetap berlaku saat
// halaman dimuat ulang dan sinkron antar-tab pada perangkat yang sama.
const IDLE_TIMEOUT_MS = 7 * 60 * 1000
const IDLE_STORAGE_KEY = 'sigesit.idle.lastActivity'
const IDLE_LOGOUT_MESSAGE = 'Anda telah keluar otomatis karena tidak ada aktivitas selama 7 menit. Silakan masuk kembali.'

type TokenRefresh = { token: string | null; reason: string | null }
let activeTokenRefresh: Promise<TokenRefresh> | null = null

/** Refresh sesi dengan single-flight supaya dua permintaan bersamaan tidak balapan. */
function refreshAccessToken(client: NonNullable<typeof supabase>): Promise<TokenRefresh> {
  if (!activeTokenRefresh) {
    activeTokenRefresh = (async (): Promise<TokenRefresh> => {
      try {
        const { data, error } = await client.auth.refreshSession()
        if (error) {
          console.warn('[auth] Refresh token gagal:', error.message)
          return { token: null, reason: error.message }
        }
        const token = data.session?.access_token ?? null
        if (!token) return { token: null, reason: 'Sesi baru tidak ditemukan' }
        console.log('[auth] Token diperbarui, sisa umur:', tokenSecondsLeft(token), 'detik')
        return { token, reason: null }
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'Refresh token gagal'
        console.warn('[auth] Refresh token error:', reason)
        return { token: null, reason }
      }
    })().finally(() => {
      activeTokenRefresh = null
    })
  }
  return activeTokenRefresh
}

function isUnauthenticated(message: string | null, status: number | null): boolean {
  if (status === 401) return true
  if (!message) return false
  return message === 'Tidak terautentikasi'
    || message === 'Invalid JWT'
    || /\b(jwt|token)\b.*\b(invalid|expired|malformed|not authenticated)\b/i.test(message)
}

async function invokeAdminUsers(payload: Record<string, unknown>) {
  if (!supabase) {
    return {
      data: null,
      error: new Error('Koneksi Supabase belum tersedia.'),
    }
  }
  const client = supabase

  // Ambil token yang masih berlaku; refresh proaktif bila tinggal < 60 detik.
  const readAccessToken = async (): Promise<TokenRefresh> => {
    const { data: sessionData } = await client.auth.getSession()
    const token = sessionData.session?.access_token ?? null
    if (!token) return refreshAccessToken(client)

    const left = tokenSecondsLeft(token)
    if (left !== null && left < 60) {
      console.log(`[auth] Token hampir kedaluwarsa (${left}s), refresh proaktif.`)
      const refreshed = await refreshAccessToken(client)
      // Jika refresh gagal, tetap coba dengan token lama; respons fungsi yang memastikan.
      if (!refreshed.token) console.warn('[auth] Refresh proaktif gagal, memakai token lama:', refreshed.reason)
      return refreshed.token ? refreshed : { token, reason: refreshed.reason }
    }
    return { token, reason: null }
  }

  const invokeWithToken = (accessToken: string) =>
    client.functions.invoke('admin-users', {
      body: payload,
      headers: { Authorization: `Bearer ${accessToken}` },
    })

  const read = await readAccessToken()
  if (!read.token) {
    return { data: null, error: new Error(read.reason ? `${SESSION_HELP} (${read.reason})` : SESSION_HELP) }
  }

  let accessToken = read.token
  let response = await invokeWithToken(accessToken)
  const initialError = response.error ? await getFunctionErrorMessage(response.error) : null
  const initialResultError = (response.data as { error?: string } | null)?.error ?? null

  if (isUnauthenticated(initialError ?? initialResultError, getFunctionStatus(response.error))) {
    console.warn('[auth] admin-users menolak token, refresh ulang lalu coba lagi.', {
      initialError,
      initialResultError,
      tokenSisa: tokenSecondsLeft(accessToken),
    })
    const refreshed = await refreshAccessToken(client)
    if (!refreshed.token) {
      return { data: null, error: new Error(`${SESSION_HELP} (${refreshed.reason ?? 'token tidak valid'})`) }
    }

    accessToken = refreshed.token
    response = await invokeWithToken(accessToken)
    const retryError = response.error ? await getFunctionErrorMessage(response.error) : null
    const retryResultError = (response.data as { error?: string } | null)?.error ?? null
    if (isUnauthenticated(retryError ?? retryResultError, getFunctionStatus(response.error))) {
      // Token sudah fresh tetapi tetap ditolak → kemungkinan konfigurasi/env fungsi.
      console.error('[auth] Token baru tetap ditolak admin-users.', { retryError, retryResultError })
      return { data: null, error: new Error(`${SESSION_HELP} (token baru tetap ditolak)`) }
    }
  }

  return response
}

const initialKelurahan: Region[] = [{ id: 'kel-1', name: 'Padasuka', code: '3273011001' }]
const initialRw: Region[] = [
  { id: 'rw-1', name: '01', kelurahanId: 'kel-1' },
  { id: 'rw-5', name: '05', kelurahanId: 'kel-1' },
]
const initialRt: Region[] = [
  { id: 'rt-1', name: '01', rwId: 'rw-5' },
  { id: 'rt-2', name: '02', rwId: 'rw-5' },
  { id: 'rt-3', name: '03', rwId: 'rw-5' },
]



function App() {
  const [view, setView] = useState<View>('beranda')
  const [online, setOnline] = useState(true)
  const [kelurahan, setKelurahan] = useState(initialKelurahan)
  const [rw, setRw] = useState(initialRw)
  const [rt, setRt] = useState(initialRt)
  const [regionsLoaded, setRegionsLoaded] = useState(false)
  const [locations, setLocations] = useState<Location[]>([])
  const [waterTests, setWaterTests] = useState<WaterQualityTest[]>([])
  const [airTests, setAirTests] = useState<AirQualityTest[]>([])
  const [foodInspections, setFoodInspections] = useState<FoodInspectionResult[]>([])
  
  const reloadLocations = useCallback(async () => {
    if (!supabaseConfigured || !supabase) return
    try {
      console.log('Loading locations from database...')
      const { data, error } = await supabase.from('locations').select('*')
      console.log('Load locations result:', { data, error: error?.message, dataLength: data?.length })

      if (error) {
        console.error('Error loading locations:', error)
        return
      }

      if (data && data.length > 0) {
        const mapped = (data as LocationRow[]).map(mapLocationRow)
        // Sort numerik (mis: 1., 2., 10.) agar urutan tidak loncat 1 → 10.
        mapped.sort((a, b) => a.name.localeCompare(b.name, 'id-ID', { numeric: true, sensitivity: 'base' }))
        setLocations(mapped)
        console.log('Locations loaded successfully:', data.length)
      } else {
        setLocations([])
        console.log('No locations found in database')
      }
    } catch (err) {
      console.error('Unexpected error loading locations:', err)
    }
  }, [])

  // Apply theme settings on app load
  useEffect(() => {
    const settings = loadSettings()
    const theme = getThemeById(settings.theme)
    document.documentElement.style.setProperty('--forest', theme.colors.primary)
    document.documentElement.style.setProperty('--teal', theme.colors.primaryLight)
    document.documentElement.style.setProperty('--mint', theme.colors.primaryBg)
    document.documentElement.style.setProperty('--ink', theme.colors.text)
    document.documentElement.style.setProperty('--muted', theme.colors.textSecondary)
    document.documentElement.style.setProperty('--line', theme.colors.border)
    document.documentElement.style.setProperty('--paper', theme.colors.surface)
    document.documentElement.style.fontFamily = settings.fontFamily
  }, [])
  const [pkmInfo, setPkmInfo] = useState<PKMInfo | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [authReady, setAuthReady] = useState(!supabaseConfigured)
  const [authNotice, setAuthNotice] = useState('')
  const [showChangePassword, setShowChangePassword] = useState(false)
  // Pop up "Pembaruan Sistem": entri changelog yang belum dilihat pengguna.
  const [updateNotes, setUpdateNotes] = useState<ChangelogEntry[]>([])
  // Banner "versi baru tersedia" untuk tab yang sudah lama terbuka.
  const [availableVersion, setAvailableVersion] = useState<string | null>(null)
  const [changePasswordError, setChangePasswordError] = useState('')
  const [changePasswordSubmitting, setChangePasswordSubmitting] = useState(false)
  // Modal "buat kata sandi baru" setelah user membuka tautan Lupa password.
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false)
  const [recoveryError, setRecoveryError] = useState('')
  const [recoverySubmitting, setRecoverySubmitting] = useState(false)

  const reloadWaterTests = useCallback(async () => {
    if (!supabaseConfigured || !supabase || !profile) return
    try {
      console.log('Loading water quality tests for officer:', profile.id)
      const data = await fetchAllRows(
        'water_quality_tests',
        '*',
        (q) => (profile.role === 'kader' ? q.eq('officer_id', profile.id) : q),
        { column: 'test_date' },
      )
      console.log('Load water quality tests result:', { dataLength: data?.length })

      if (data && data.length > 0) {
        setWaterTests((data as WaterQualityTestRow[]).map(mapWaterQualityTestRow))
        console.log('Water quality tests loaded successfully:', data.length)
      } else {
        setWaterTests([])
        console.log('No water quality tests found')
      }
    } catch (err) {
      console.error('Unexpected error loading water quality tests:', err)
    }
  }, [profile])

  const reloadAirTests = useCallback(async () => {
    if (!supabaseConfigured || !supabase || !profile) return
    try {
      console.log('Loading air quality tests for officer:', profile.id)
      const data = await fetchAllRows(
        'air_quality_tests',
        '*',
        (q) => (profile.role === 'kader' ? q.eq('officer_id', profile.id) : q),
        { column: 'test_date' },
      )
      console.log('Load air quality tests result:', { dataLength: data?.length })

      if (data && data.length > 0) {
        setAirTests((data as AirQualityTestRow[]).map(mapAirQualityTestRow))
        console.log('Air quality tests loaded successfully:', data.length)
      } else {
        setAirTests([])
        console.log('No air quality tests found')
      }
    } catch (err) {
      console.error('Unexpected error loading air quality tests:', err)
    }
  }, [profile])

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !profile) return
    
    const data = new FormData(event.currentTarget)
    const currentPassword = String(data.get('currentPassword') ?? '')
    const newPassword = String(data.get('newPassword') ?? '')
    const confirmPassword = String(data.get('confirmPassword') ?? '')
    
    setChangePasswordError('')
    
    if (newPassword !== confirmPassword) {
      setChangePasswordError('Kata sandi baru tidak cocok dengan konfirmasi.')
      return
    }
    
    if (newPassword.length < 8) {
      setChangePasswordError('Kata sandi baru minimal 8 karakter.')
      return
    }
    
    setChangePasswordSubmitting(true)
    
    try {
      // First verify current password
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: profile.email || '',
        password: currentPassword
      })
      
      if (signInError) {
        setChangePasswordError('Kata sandi saat ini salah.')
        setChangePasswordSubmitting(false)
        return
      }
      
      // Update to new password
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword
      })
      
      if (updateError) {
        setChangePasswordError('Gagal memperbarui kata sandi: ' + updateError.message)
        setChangePasswordSubmitting(false)
        return
      }
      
      // Update the is_temp_password flag in profiles.
      // Catatan keamanan: jangan pernah menyimpan plaintext password di database.
      const { error: profileError } = await supabase.from('profiles').update({
        is_temp_password: false,
      }).eq('id', profile.id)
      
      if (profileError) {
        setChangePasswordError('Gagal memperbarui status kata sandi: ' + profileError.message)
        setChangePasswordSubmitting(false)
        return
      }
      
      // Update local profile state
      setProfile({ ...profile, isTempPassword: false })
      setShowChangePassword(false)
      alert('Kata sandi berhasil diubah!')
    } catch (err) {
      setChangePasswordError('Terjadi kesalahan: ' + (err instanceof Error ? err.message : 'Unknown error'))
    } finally {
      setChangePasswordSubmitting(false)
    }
  }

  // Kata sandi baru dari tautan pemulihan (Lupa password). Tidak perlu
  // memasukkan kata sandi lama karena sesi recovery sudah terotentikasi.
  async function handleSetNewPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !session) return

    const data = new FormData(event.currentTarget)
    const newPassword = String(data.get('newPassword') ?? '')
    const confirmPassword = String(data.get('confirmPassword') ?? '')

    setRecoveryError('')

    if (newPassword !== confirmPassword) {
      setRecoveryError('Kata sandi baru tidak cocok dengan konfirmasi.')
      return
    }

    if (newPassword.length < 8) {
      setRecoveryError('Kata sandi baru minimal 8 karakter.')
      return
    }

    setRecoverySubmitting(true)

    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })

      if (updateError) {
        setRecoveryError('Gagal memperbarui kata sandi: ' + updateError.message)
        return
      }

      // Tandai kata sandi sudah permanen supaya tidak dipaksa ganti lagi.
      // Catatan keamanan: jangan pernah menyimpan plaintext password di database.
      const { error: profileError } = await supabase.from('profiles').update({
        is_temp_password: false,
      }).eq('id', session.user.id)

      if (profileError) {
        console.warn('Gagal memperbarui status kata sandi:', profileError.message)
      }

      setProfile(current => current ? { ...current, isTempPassword: false } : current)
      setShowRecoveryPassword(false)
      alert('Kata sandi berhasil diubah! Gunakan kata sandi baru untuk login berikutnya.')
    } catch (err) {
      setRecoveryError('Terjadi kesalahan: ' + (err instanceof Error ? err.message : 'Unknown error'))
    } finally {
      setRecoverySubmitting(false)
    }
  }

  useEffect(() => {
    if (!supabaseConfigured || !supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      setAuthReady(true)
      if (newSession) setAuthNotice('')
      // Tautan "Lupa password?" diterima — minta user membuat kata sandi baru.
      if (event === 'PASSWORD_RECOVERY') {
        // Sesi baru dari tautan pemulihan: mulai hitungan idle dari sekarang.
        localStorage.setItem(IDLE_STORAGE_KEY, String(Date.now()))
        setAuthNotice('')
        setShowRecoveryPassword(true)
        setRecoveryError('')
        // Bersihkan parameter tautan dari URL supaya refresh tidak memicu ulang.
        try {
          const url = new URL(window.location.href)
          url.searchParams.delete('code')
          url.searchParams.delete('type')
          url.searchParams.delete('error')
          url.hash = ''
          window.history.replaceState(null, '', url.pathname + url.search)
        } catch { /* abaikan */ }
      }
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  // ==================== Logout otomatis setelah 7 menit idle ====================
  useEffect(() => {
    if (!supabaseConfigured || !supabase || !session) return
    const client = supabase
    const now = Date.now()
    let lastActivity = Number(localStorage.getItem(IDLE_STORAGE_KEY)) || 0
    // Sesi lama (sebelum fitur ini ada / belum ada penanda) mulai dihitung dari sekarang.
    if (!lastActivity || lastActivity > now) {
      lastActivity = now
      localStorage.setItem(IDLE_STORAGE_KEY, String(now))
    }
    let lastPersist = lastActivity
    let loggingOut = false

    const markActivity = () => {
      if (loggingOut) return
      const t = Date.now()
      lastActivity = t
      // Batasi penulisan localStorage (mousemove/scroll sangat sering).
      if (t - lastPersist >= 1000) {
        lastPersist = t
        localStorage.setItem(IDLE_STORAGE_KEY, String(t))
      }
    }

    const checkIdle = () => {
      if (loggingOut) return
      const stored = Number(localStorage.getItem(IDLE_STORAGE_KEY)) || 0
      if (stored > lastActivity) lastActivity = stored
      if (Date.now() - lastActivity < IDLE_TIMEOUT_MS) return
      loggingOut = true
      localStorage.removeItem(IDLE_STORAGE_KEY)
      setAuthNotice(IDLE_LOGOUT_MESSAGE)
      void client.auth.signOut()
    }

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove', 'mousedown', 'pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll', 'click', 'input',
    ]
    activityEvents.forEach((name) => {
      window.addEventListener(name, markActivity, { passive: true, capture: true })
    })
    const timer = window.setInterval(checkIdle, 1000)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkIdle()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', checkIdle)
    checkIdle()

    return () => {
      activityEvents.forEach((name) => {
        window.removeEventListener(name, markActivity, { capture: true })
      })
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', checkIdle)
    }
  }, [session?.user.id])

  useEffect(() => {
    async function loadProfile() {
      if (!supabase || !session) { setProfile(null); profileSessionRef.current = null; return }
      // Retry profile loading with delay if initial load fails
      for (let i = 0; i < 3; i++) {
        const { data, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).single()
        console.log('Load profile result:', { data, error: error?.message, userId: session.user.id, attempt: i + 1 })
        if (!error && data) {
          const profileData = mapProfileRow(data as ProfileRow)
          setProfile(profileData)
          // Tampilkan modal ganti password hanya saat sesi user baru terbentuk
          // (login). Pembacaan ulang dalam sesi yang sama tidak boleh
          // memunculkan ulang modal dari data basi.
          if (profileData.isTempPassword && profileSessionRef.current !== session.user.id) {
            setShowChangePassword(true)
          }
          profileSessionRef.current = session.user.id
          return
        }
        if (i < 2) await new Promise(resolve => setTimeout(resolve, 500))
      }
      // If all retries fail, create a basic profile object for fallback
      console.warn('Profile loading failed after retries, using fallback')
      setProfile({
        id: session.user.id,
        fullName: 'User',
        username: session.user.email?.split('@')[0] || 'user',
        nik: '',
        phone: '',
        email: session.user.email || null,
        role: 'kader',
        isActive: true,
        moduleAccess: getDefaultModuleAccess('kader')
      })
    }
    void loadProfile()
  }, [session])

  // ==================== Pop up "Pembaruan Sistem" ====================
  // Muncul setelah login bila ada entri changelog yang belum pernah dilihat
  // pengguna (lihat src/lib/changelog.ts). Penanda "sudah dilihat" baru ditulis
  // saat tombol "Mengerti" ditekan, sehingga pop up tidak muncul dua kali.
  useEffect(() => {
    if (!profile) return
    const unseen = unseenChangelogEntries(readSeenChangelogId())
    if (unseen.length > 0) setUpdateNotes(unseen)
  }, [profile])

  function dismissUpdateNotes() {
    markAllChangelogSeen()
    setUpdateNotes([])
  }

  // ==================== Auto-update (PWA) ====================
  // Logika pindah ke src/lib/pwa.ts dan dipanggil dari main.tsx, sehingga
  // pengecekan update tetap berjalan di halaman login (tidak bergantung pada
  // selesainya pemuatan profil setelah login).
  useEffect(() => {
    let cancelled = false
    const applyVersion = (version: string) => {
      if (!cancelled && version && version !== __APP_VERSION__) setAvailableVersion(version)
    }
    const onUpdateAvailable = (event: Event) => {
      applyVersion(String((event as CustomEvent<string>).detail ?? ''))
    }
    window.addEventListener(UPDATE_AVAILABLE_EVENT, onUpdateAvailable)
    void checkOutdatedBuild().then((version) => { if (version) applyVersion(version) })
    return () => {
      cancelled = true
      window.removeEventListener(UPDATE_AVAILABLE_EVENT, onUpdateAvailable)
    }
  }, [])

  const reloadRegions = useCallback(async () => {
    async function loadRegions() {
      if (supabaseConfigured && supabase) {
        try {
          console.log('Loading regions from database...')
          const [kelurahanResult, rwResult, rtResult] = await Promise.all([
            supabase.from('kelurahan').select('id, name, code').order('name'),
            supabase.from('rw').select('id, number, kelurahan_id'),
            supabase.from('rt').select('id, number, rw_id'),
          ])
          console.log('Regions load result:', { 
            kelurahanError: kelurahanResult.error?.message, 
            rwError: rwResult.error?.message, 
            rtError: rtResult.error?.message,
            kelurahanCount: kelurahanResult.data?.length,
            rwCount: rwResult.data?.length,
            rtCount: rtResult.data?.length
          })
          
          if (!kelurahanResult.error && !rwResult.error && !rtResult.error) {
            const kelurahanData = kelurahanResult.data.map((item) => ({ id: item.id, name: item.name, code: item.code }))
            setKelurahan(kelurahanData)
            
            // Sort RW by kelurahan name, then by number
            const rwData = rwResult.data.map((item) => ({ id: item.id, name: item.number, kelurahanId: item.kelurahan_id }))
            rwData.sort((a, b) => {
              const kelurahanA = kelurahanData.find((k: { id: string; name: string; code?: string }) => k.id === a.kelurahanId)?.name || ''
              const kelurahanB = kelurahanData.find((k: { id: string; name: string; code?: string }) => k.id === b.kelurahanId)?.name || ''
              if (kelurahanA !== kelurahanB) return kelurahanA.localeCompare(kelurahanB)
              const numA = parseInt(a.name, 10) || 0
              const numB = parseInt(b.name, 10) || 0
              return numA - numB
            })
            setRw(rwData)
            
            // Sort RT by kelurahan name, then RW number, then RT number
            const rtData = rtResult.data.map((item) => ({ id: item.id, name: item.number, rwId: item.rw_id }))
            rtData.sort((a, b) => {
              const rwA = rwData.find((r) => r.id === a.rwId)
              const rwB = rwData.find((r) => r.id === b.rwId)
              const kelurahanA = kelurahanData.find((k: { id: string; name: string; code?: string }) => k.id === rwA?.kelurahanId)?.name || ''
              const kelurahanB = kelurahanData.find((k: { id: string; name: string; code?: string }) => k.id === rwB?.kelurahanId)?.name || ''
              if (kelurahanA !== kelurahanB) return kelurahanA.localeCompare(kelurahanB)
              if (rwA?.name !== rwB?.name) {
                const rwNumA = parseInt(rwA?.name || '0', 10) || 0
                const rwNumB = parseInt(rwB?.name || '0', 10) || 0
                return rwNumA - rwNumB
              }
              const rtNumA = parseInt(a.name, 10) || 0
              const rtNumB = parseInt(b.name, 10) || 0
              return rtNumA - rtNumB
            })
            setRt(rtData)
            
            setRegionsLoaded(true)
            console.log('Regions loaded successfully from database')
            return
          } else {
            console.error('Error loading regions:', { kelurahanError: kelurahanResult.error, rwError: rwResult.error, rtError: rtResult.error })
          }
        } catch (err) {
          console.error('Unexpected error loading regions:', err)
        }
      }
      // Fallback to localStorage if Supabase fails or not configured
      console.log('Using fallback to localStorage for regions')
      const stored = localStorage.getItem('sigesit-regions')
      if (stored) {
        const data = JSON.parse(stored) as { kelurahan: Region[]; rw: Region[]; rt: Region[] }
        setKelurahan(data.kelurahan)
        
        // Sort RW even when loading from localStorage
        const sortedRw = [...data.rw]
        sortedRw.sort((a, b) => {
          const kelurahanA = data.kelurahan.find((k: { id: string; name: string; code?: string }) => k.id === a.kelurahanId)?.name || ''
          const kelurahanB = data.kelurahan.find((k: { id: string; name: string; code?: string }) => k.id === b.kelurahanId)?.name || ''
          if (kelurahanA !== kelurahanB) return kelurahanA.localeCompare(kelurahanB)
          const numA = parseInt(a.name, 10) || 0
          const numB = parseInt(b.name, 10) || 0
          return numA - numB
        })
        setRw(sortedRw)
        
        // Sort RT even when loading from localStorage
        const sortedRt = [...data.rt]
        sortedRt.sort((a, b) => {
          const rwA = sortedRw.find((r) => r.id === a.rwId)
          const rwB = sortedRw.find((r) => r.id === b.rwId)
          const kelurahanA = data.kelurahan.find((k: { id: string; name: string; code?: string }) => k.id === rwA?.kelurahanId)?.name || ''
          const kelurahanB = data.kelurahan.find((k: { id: string; name: string; code?: string }) => k.id === rwB?.kelurahanId)?.name || ''
          if (kelurahanA !== kelurahanB) return kelurahanA.localeCompare(kelurahanB)
          if (rwA?.name !== rwB?.name) {
            const rwNumA = parseInt(rwA?.name || '0', 10) || 0
            const rwNumB = parseInt(rwB?.name || '0', 10) || 0
            return rwNumA - rwNumB
          }
          const rtNumA = parseInt(a.name, 10) || 0
          const rtNumB = parseInt(b.name, 10) || 0
          return rtNumA - rtNumB
        })
        setRt(sortedRt)
      }
      setRegionsLoaded(true)
    }
    void loadRegions()
  }, [])

  useEffect(() => {
    void reloadRegions()
  }, [reloadRegions])

  useEffect(() => {
    if (regionsLoaded && !supabaseConfigured) {
      localStorage.setItem('sigesit-regions', JSON.stringify({ kelurahan, rw, rt }))
    }
  }, [kelurahan, rw, rt, regionsLoaded])

  // Locations are protected by RLS (has_module_access(auth.uid(), 'lokasi')), so they can only be
  // read once a session/profile exists. Loading them at mount (pre-auth) returned zero rows, which
  // is why Uji Air/Udara showed "Lokasi tidak ditemukan" until a manual refresh.
  const authUserId = session?.user.id ?? null
  const profileId = profile?.id ?? null
  useEffect(() => {
    if (!authUserId) return
    void reloadLocations()
  }, [reloadLocations, authUserId, profileId])

  // Regions are RLS-gated like locations: the mount load can run before the
  // session is ready and return zero rows, leaving kelurahan/RW/RT selects
  // empty until a manual refresh. Reload once auth becomes available.
  const regionsAuthReloaded = useRef(false)
  // Mencegah modal ganti-password muncul dari pembacaan profil basi dalam sesi
  // yang sama (mis. re-auth saat verifikasi password lama). Modal hanya
  // otomatis tampil saat sesi user baru terbentuk (login).
  const profileSessionRef = useRef<string | null>(null)
  useEffect(() => {
    if (!authUserId) return
    if (regionsAuthReloaded.current) return
    regionsAuthReloaded.current = true
    void reloadRegions()
  }, [reloadRegions, authUserId])

  useEffect(() => {
    async function loadPKMInfo() {
      if (supabaseConfigured && supabase) {
        try {
          console.log('Loading PKM info from database...')
          // maybeSingle(): tabel bisa masih kosong. single() dianggap error (406)
          // oleh PostgREST saat 0 baris, sehingga console penuh error palsu.
          const { data, error } = await supabase.from('pkm_info').select('*').limit(1).maybeSingle()
          console.log('Load PKM info result:', { data, error: error?.message })
          
          if (error) {
            console.error('Error loading PKM info:', error)
          } else if (data) {
            setPkmInfo(mapPKMInfoRow(data as PKMInfoRow))
            console.log('PKM info loaded successfully')
          }
        } catch (err) {
          console.error('Unexpected error loading PKM info:', err)
        }
      }
    }
    void loadPKMInfo()
  }, [])

  // Auto-load water tests when switching to uji_air view
  useEffect(() => {
    if (view === 'uji_air' && locations.length > 0) {
      void reloadWaterTests()
    }
  }, [view, reloadWaterTests, locations.length])

  // Auto-load air tests when switching to uji_udara view
  useEffect(() => {
    if (view === 'uji_udara' && locations.length > 0) {
      void reloadAirTests()
    }
  }, [view, reloadAirTests, locations.length])

  // Reload tests when locations are loaded (to fix location display issue)
  useEffect(() => {
    if (locations.length > 0) {
      if (view === 'uji_air') {
        void reloadWaterTests()
      }
      if (view === 'uji_udara') {
        void reloadAirTests()
      }
    }
  }, [locations.length, view, reloadWaterTests, reloadAirTests])

  // Redirect away from views the current role is not allowed to open
  useEffect(() => {
    if (!profile) return
    const guarded: Partial<Record<View, keyof ModuleAccess>> = {
      entry: 'entry', wilayah: 'wilayah', pengguna: 'pengguna', lokasi: 'lokasi',
      uji_air: 'uji_air', uji_udara: 'uji_udara', pangan: 'pangan', group_tpp: 'group_tpp',
      posyandu: 'posyandu',
      ckg_posyandu: 'ckg_posyandu',
      pemetaan: 'pemetaan',
    }
    const moduleKey = guarded[view]
    if (moduleKey && !canAccessModule(profile, moduleKey)) setView('beranda')
  }, [profile, view])

  if (supabaseConfigured && !authReady) return <main className="auth-shell"><p className="auth-loading">Memuat sesi…</p></main>
  if (supabaseConfigured && !session) return <LoginPage notice={authNotice} />
  if (supabaseConfigured && !profile) return <main className="auth-shell"><p className="auth-loading">Memuat profil…</p></main>

  const displayName = profile?.fullName ?? 'Syifa Zahra'
  const initials = displayName.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()
  // When Supabase is not configured there is no profile; keep the UI fully browsable (demo mode).
  const demoMode = !profile
  const access = {
    entry: demoMode || canAccessModule(profile, 'entry'),
    wilayah: demoMode || canAccessModule(profile, 'wilayah'),
    pengguna: demoMode || canAccessModule(profile, 'pengguna'),
    lokasi: demoMode || canAccessModule(profile, 'lokasi'),
    uji_air: demoMode || canAccessModule(profile, 'uji_air'),
    uji_udara: demoMode || canAccessModule(profile, 'uji_udara'),
    pangan: demoMode || canAccessModule(profile, 'pangan'),
    group_tpp: demoMode || canAccessModule(profile, 'group_tpp'),
    posyandu: demoMode || canAccessModule(profile, 'posyandu'),
    posyandu_master: demoMode || canAccessModule(profile, 'posyandu_master'),
    ckg_posyandu: demoMode || canAccessModule(profile, 'ckg_posyandu'),
    pemetaan: demoMode || canAccessModule(profile, 'pemetaan'),
    laporan: true,
    laporan_dbd: true,
  }
  const showPemeriksaan = access.uji_air || access.uji_udara || access.pangan || access.posyandu || access.ckg_posyandu
  const showDataMaster = access.wilayah || access.lokasi || access.group_tpp || access.pengguna
  const pkmName = 'KOTA CIMAHI'
  const pkmLogo = pkmInfo?.logoUrl

  return <main className="app-shell">
    {/* Change Password Modal for Temporary Password */}
    {showChangePassword && !showRecoveryPassword && (
      <div className="modal-overlay">
        <div className="modal-content auth-card" style={{ maxWidth: '400px', margin: '100px auto' }}>
          <h2>Ubah Kata Sandi</h2>
          <p>Anda harus mengubah kata sandi sementara sebelum melanjutkan.</p>
          {changePasswordError && <div className="auth-error">{changePasswordError}</div>}
          <form onSubmit={handleChangePassword}>
            <label>
              Kata sandi saat ini
              <input name="currentPassword" required type="password" autoComplete="current-password" />
            </label>
            <label>
              Kata sandi baru
              <input name="newPassword" required type="password" minLength={8} autoComplete="new-password" />
            </label>
            <label>
              Konfirmasi kata sandi baru
              <input name="confirmPassword" required type="password" minLength={8} autoComplete="new-password" />
            </label>
            <button className="primary" disabled={changePasswordSubmitting} type="submit" style={{ width: '100%', marginTop: '16px' }}>
              {changePasswordSubmitting ? 'Memproses…' : 'Ubah Kata Sandi'}
            </button>
          </form>
        </div>
      </div>
    )}
    {/* Modal buat kata sandi baru setelah membuka tautan Lupa password */}
    {showRecoveryPassword && session && (
      <div className="modal-overlay">
        <div className="modal-content auth-card" style={{ maxWidth: '400px', margin: '100px auto' }}>
          <h2>Buat Kata Sandi Baru</h2>
          <p>Tautan pemulihan diterima. Tentukan kata sandi baru untuk akun Anda.</p>
          {recoveryError && <div className="auth-error">{recoveryError}</div>}
          <form onSubmit={handleSetNewPassword}>
            <label>
              Kata sandi baru
              <input name="newPassword" required type="password" minLength={8} autoComplete="new-password" />
            </label>
            <label>
              Konfirmasi kata sandi baru
              <input name="confirmPassword" required type="password" minLength={8} autoComplete="new-password" />
            </label>
            <button className="primary" disabled={recoverySubmitting} type="submit" style={{ width: '100%', marginTop: '16px' }}>
              {recoverySubmitting ? 'Memproses…' : 'Simpan Kata Sandi Baru'}
            </button>
          </form>
        </div>
      </div>
    )}
    {/* Pop up "Pembaruan Sistem" — hanya muncul bila ada changelog yang belum dilihat */}
    {updateNotes.length > 0 && !showChangePassword && !showRecoveryPassword && (
      <div className="modal-overlay">
        <div className="modal-content update-notes" role="dialog" aria-modal="true" aria-labelledby="update-notes-title">
          <div className="update-notes-head">
            <span className="update-notes-badge">BARU</span>
            <h2 id="update-notes-title">Pembaruan Sistem</h2>
          </div>
          <p className="update-notes-sub">Ada perubahan / perbaikan terbaru. Baca ringkasannya, lalu tekan Mengerti.</p>
          <div className="update-notes-list">
            {updateNotes.map((entry) => (
              <article key={entry.id}>
                <header>
                  <strong>{entry.title}</strong>
                  <time dateTime={entry.date}>
                    {new Date(`${entry.date}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </time>
                </header>
                <ul>
                  {entry.items.map((item, index) => <li key={index}>{item}</li>)}
                </ul>
              </article>
            ))}
          </div>
          <button className="primary" onClick={dismissUpdateNotes} type="button">Mengerti</button>
        </div>
      </div>
    )}
    {availableVersion && (
      <div className="update-banner" role="status" aria-live="polite">
        <span>Versi baru SIGESIT tersedia (v{availableVersion}). Muat ulang agar perubahan terbaru aktif.</span>
        <button className="primary" onClick={() => { void reloadToLatestBuild() }} type="button">Muat Ulang Sekarang</button>
      </div>
    )}
    <header className="topbar">
      <div className="brand">
        <img className="brand-logo" src="/Aset/logo-sigesit-mark.png" alt="Logo SIGESIT Sadakeling" />
        <div><strong>SIGESIT SADAKELING {pkmName}</strong></div>
      </div>
      <div className="topbar-actions">
        {isDemoSessionActive() && (
          <>
            <span
              title="Mode Demo aktif — data dummy, hanya tersimpan di perangkat ini (localStorage)"
              style={{
                background: '#f59e0b', color: '#1f2937', fontWeight: 700, fontSize: '0.72rem',
                padding: '4px 10px', borderRadius: '999px', letterSpacing: '0.4px', marginRight: '8px'
              }}
            >
              🧪 MODE DEMO
            </span>
            <button
              type="button"
              title="Hapus seluruh data demo dari perangkat ini lalu muat ulang"
              onClick={() => {
                if (window.confirm('Hapus semua data demo (cache perangkat) dan kembalikan ke kondisi awal?')) {
                  clearDemoDeviceCache()
                  window.location.reload()
                }
              }}
              style={{
                background: 'transparent', color: '#f59e0b', border: '1px solid #f59e0b',
                borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700,
                padding: '4px 10px', cursor: 'pointer', marginRight: '8px'
              }}
            >
              Reset Data Demo
            </button>
          </>
        )}
        <span className="topbar-copy">Copyright : Januari 2026</span><span className="topbar-version" title="Versi build aplikasi">v{typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}</span><button className={`connection ${online ? 'online' : 'offline'}`} onClick={() => setOnline(!online)} type="button"><i />{online ? 'Terhubung' : 'Offline'}</button><button className="avatar" type="button" aria-label={`Profil ${displayName}`}>{initials || 'SZ'}</button>{session && <button className="logout" onClick={() => { localStorage.removeItem(IDLE_STORAGE_KEY); setAuthNotice(''); void supabase?.auth.signOut() }} type="button">Keluar</button>}
      </div>
    </header>
    <section className="workspace">
      <aside className="sidebar">
        {pkmLogo && (
          <div style={{ padding: '16px', textAlign: 'center', marginBottom: '16px' }}>
            <img src={pkmLogo} alt="Logo PKM" style={{ width: '60px', height: '60px', borderRadius: '12px', objectFit: 'contain' }} />
          </div>
        )}
        <p className="side-label">MENU UTAMA</p>
        <nav>
          <button className={view === 'beranda' ? 'active' : ''} onClick={() => setView('beranda')} type="button"><span>⌂</span> Over View</button>
          {access.entry && <button className={view === 'entry' ? 'active' : ''} onClick={() => setView('entry')} type="button"><span>+</span> Entry Data</button>}
        </nav>
        {showPemeriksaan && <>
          <p className="side-label">PEMERIKSAAN</p>
          <nav>
            {access.uji_air && <button className={view === 'uji_air' ? 'active' : ''} onClick={() => { setView('uji_air'); void reloadWaterTests(); }} type="button"><span>💧</span> Uji Air</button>}
            {access.uji_udara && <button className={view === 'uji_udara' ? 'active' : ''} onClick={() => { setView('uji_udara'); void reloadAirTests(); }} type="button"><span>🌬️</span> Uji Udara</button>}
            {access.pangan && <button className={view === 'pangan' ? 'active' : ''} onClick={() => setView('pangan')} type="button"><span>🍱</span> Hasil Pangan/Makanan</button>}
            {access.posyandu && <button className={view === 'posyandu' ? 'active' : ''} onClick={() => setView('posyandu')} type="button"><span>🩺</span> CKG & POSBINDU</button>}
            {access.ckg_posyandu && <button className={view === 'ckg_posyandu' ? 'active' : ''} onClick={() => setView('ckg_posyandu')} type="button"><span>🧒</span> CKG &amp; POSYANDU</button>}
          </nav>
        </>}
        {access.pemetaan && <>
          <p className="side-label">PEMETAAN</p>
          <nav>
            <button className={view === 'pemetaan' ? 'active' : ''} onClick={() => setView('pemetaan')} type="button"><span>🔗</span> Pemetaan Data</button>
          </nav>
        </>}
        {showDataMaster && <>
          <p className="side-label">DATA MASTER</p>
          <nav>
            {access.wilayah && <button className={view === 'wilayah' ? 'active' : ''} onClick={() => setView('wilayah')} type="button"><span>⌘</span> Wilayah</button>}
            {access.lokasi && <button className={view === 'lokasi' ? 'active' : ''} onClick={() => setView('lokasi')} type="button"><span>📍</span> Lokasi</button>}
            {access.group_tpp && <button className={view === 'group_tpp' ? 'active' : ''} onClick={() => setView('group_tpp')} type="button"><span>📋</span> Group/Jenis TPP</button>}
            {access.pengguna && <button className={view === 'pengguna' ? 'active' : ''} onClick={() => setView('pengguna')} type="button"><span>♙</span> Pengguna</button>}
          </nav>
        </>}
        {access.laporan && <>
          <p className="side-label">LAPORAN</p>
          <nav>
            <button className={view === 'laporan' ? 'active' : ''} onClick={() => setView('laporan')} type="button"><span>📊</span> Laporan Jentik</button>
            {access.laporan_dbd && <button className={view === 'laporan_dbd' ? 'active' : ''} onClick={() => setView('laporan_dbd')} type="button"><span>🦟</span> Laporan DBD</button>}
          </nav>
        </>}
        <p className="side-label">LAINNYA</p>
        <nav>
          <button className={view === 'settings' ? 'active' : ''} onClick={() => setView('settings')} type="button"><span>⚙</span> Pengaturan</button>
        </nav>
        {/* Modul Profil disembunyikan dari navigasi */}
      </aside>
      <section className="content">{view === 'entry' && access.entry ? <EntryPage profile={profile} kelurahan={kelurahan} rw={rw} rt={rt} /> : view === 'wilayah' && access.wilayah ? <WilayahPage kelurahan={kelurahan} rw={rw} rt={rt} setKelurahan={setKelurahan} setRw={setRw} setRt={setRt} /> : view === 'pengguna' && access.pengguna ? <PenggunaPage kelurahan={kelurahan} rw={rw} rt={rt} currentUserId={session?.user.id} /> : view === 'profile' ? <ProfilePage /> : view === 'lokasi' && access.lokasi ? <LokasiPage kelurahan={kelurahan} rw={rw} rt={rt} locations={locations} reloadLocations={reloadLocations} /> : view === 'uji_air' && access.uji_air ? <UjiAirPage profile={profile} locations={locations} kelurahan={kelurahan} waterTests={waterTests} setWaterTests={setWaterTests} /> : view === 'uji_udara' && access.uji_udara ? <UjiUdaraPage profile={profile} locations={locations} kelurahan={kelurahan} airTests={airTests} setAirTests={setAirTests} /> : view === 'pangan' && access.pangan ? <PanganPage profile={profile} kelurahan={kelurahan} rw={rw} rt={rt} foodInspections={foodInspections} setFoodInspections={setFoodInspections} /> : view === 'posyandu' && access.posyandu ? <PosyanduPage profile={profile} kelurahan={kelurahan} rw={rw} rt={rt} /> : view === 'ckg_posyandu' && access.ckg_posyandu ? <CkgPosyanduAnakPage profile={profile} kelurahan={kelurahan} rw={rw} rt={rt} /> : view === 'pemetaan' && access.pemetaan ? <PemetaanPage kelurahan={kelurahan} rw={rw} rt={rt} /> : view === 'group_tpp' && access.group_tpp ? <GroupTppPage /> : view === 'laporan' && access.laporan ? <LaporanPage profile={profile} /> : view === 'laporan_dbd' && access.laporan_dbd ? <LaporanDbdPage profile={profile} /> : view === 'settings' ? <SettingsPage profile={profile} /> : <Dashboard view={view} setView={setView} access={access} profile={profile} pkmInfo={pkmInfo} kelurahan={kelurahan} locations={locations} />}</section>
    </section>
  </main>
}

function WilayahPage({ kelurahan, rw, rt, setKelurahan, setRw, setRt }: { kelurahan: Region[]; rw: Region[]; rt: Region[]; setKelurahan: (items: Region[]) => void; setRw: (items: Region[]) => void; setRt: (items: Region[]) => void }) {
  const [level, setLevel] = useState<RegionLevel>('kelurahan')
  const [editing, setEditing] = useState<Region | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [selectedKelurahanId, setSelectedKelurahanId] = useState('')
  const [parentId, setParentId] = useState('')
  const [loading, setLoading] = useState(false)
  const [filterKelurahanId, setFilterKelurahanId] = useState('')
  const [filterRwId, setFilterRwId] = useState('')
  const items = (() => {
    if (level === 'kelurahan') return kelurahan
    if (level === 'rw') return filterKelurahanId ? rw.filter((item) => item.kelurahanId === filterKelurahanId) : rw
    // RT
    if (!filterKelurahanId) return rt
    const rwInKelurahan = rw.filter((item) => item.kelurahanId === filterKelurahanId)
    const rwIdSet = new Set(rwInKelurahan.map((item) => item.id))
    const rtInKelurahan = rt.filter((item) => item.rwId && rwIdSet.has(item.rwId))
    return filterRwId ? rtInKelurahan.filter((item) => item.rwId === filterRwId) : rtInKelurahan
  })()
  const parents = level === 'rw' ? kelurahan : rw.filter((item) => item.kelurahanId === selectedKelurahanId)

  useEffect(() => {
    // Reset filter RW kalau ganti kelurahan filter di submenu RT
    if (level === 'rt') setFilterRwId('')
  }, [filterKelurahanId, level])

  // Reload data when switching to this view
  useEffect(() => {
    async function reloadRegions() {
      if (supabaseConfigured && supabase) {
        setLoading(true)
        try {
          console.log('Reloading regions for WilayahPage...')
          const [kelurahanResult, rwResult, rtResult] = await Promise.all([
            supabase.from('kelurahan').select('id, name, code').order('name'),
            supabase.from('rw').select('id, number, kelurahan_id'),
            supabase.from('rt').select('id, number, rw_id'),
          ])
          
          let kelurahanData: Region[] = []
          
          if (!kelurahanResult.error && kelurahanResult.data) {
            kelurahanData = kelurahanResult.data.map((item) => ({ id: item.id, name: item.name, code: item.code }))
            setKelurahan(kelurahanData)
          }
          
          // Declare rwData in outer scope so it can be used in rtData.sort
          let rwData: Array<{ id: string; name: string; kelurahanId: string }> = []
          if (!rwResult.error && rwResult.data) {
            rwData = rwResult.data.map((item) => ({ id: item.id, name: item.number, kelurahanId: item.kelurahan_id }))
            rwData.sort((a, b) => {
              const kelurahanA = kelurahanData.find((k: { id: string; name: string; code?: string }) => k.id === a.kelurahanId)?.name || ''
              const kelurahanB = kelurahanData.find((k: { id: string; name: string; code?: string }) => k.id === b.kelurahanId)?.name || ''
              if (kelurahanA !== kelurahanB) return kelurahanA.localeCompare(kelurahanB)
              const numA = parseInt(a.name, 10) || 0
              const numB = parseInt(b.name, 10) || 0
              return numA - numB
            })
            setRw(rwData)
          }
          
          if (!rtResult.error && rtResult.data) {
            let rtData = rtResult.data.map((item) => ({ id: item.id, name: item.number, rwId: item.rw_id }))
            rtData.sort((a, b) => {
              const rwA = rwData.find((r) => r.id === a.rwId)
              const rwB = rwData.find((r) => r.id === b.rwId)
              const kelurahanA = kelurahanData.find((k: { id: string; name: string; code?: string }) => k.id === rwA?.kelurahanId)?.name || ''
              const kelurahanB = kelurahanData.find((k: { id: string; name: string; code?: string }) => k.id === rwB?.kelurahanId)?.name || ''
              if (kelurahanA !== kelurahanB) return kelurahanA.localeCompare(kelurahanB)
              if (rwA?.name !== rwB?.name) {
                const rwNumA = parseInt(rwA?.name || '0', 10) || 0
                const rwNumB = parseInt(rwB?.name || '0', 10) || 0
                return rwNumA - rwNumB
              }
              const rtNumA = parseInt(a.name, 10) || 0
              const rtNumB = parseInt(b.name, 10) || 0
              return rtNumA - rtNumB
            })
            setRt(rtData)
          }
          
          console.log('Regions reloaded successfully')
        } catch (err) {
          console.error('Error reloading regions:', err)
        } finally {
          setLoading(false)
        }
      }
    }
    reloadRegions()
  }, [])

  function openForm(item?: Region) {
    setEditing(item ?? null)
    const kelurahanId = level === 'rt' ? rw.find((current) => current.id === item?.rwId)?.kelurahanId ?? kelurahan[0]?.id ?? '' : item?.kelurahanId ?? ''
    setSelectedKelurahanId(kelurahanId)
    setParentId(item?.kelurahanId ?? item?.rwId ?? (level === 'rw' ? kelurahan[0]?.id ?? '' : ''))
    setFormOpen(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') ?? '').trim()
    const code = String(data.get('code') ?? '').trim()
    if (!name || (level === 'rw' && !parentId) || (level === 'rt' && (!selectedKelurahanId || !parentId))) return
    let item: Region = { id: editing?.id ?? `${level}-${Date.now()}`, name, ...(level === 'kelurahan' ? { code } : level === 'rw' ? { kelurahanId: parentId } : { rwId: parentId }) }
    if (supabaseConfigured && supabase) {
      const table = level === 'kelurahan' ? 'kelurahan' : level
      const payload = level === 'kelurahan' ? { name, code } : level === 'rw' ? { number: name, kelurahan_id: parentId } : { number: name, rw_id: parentId }
      const result = editing ? await supabase.from(table).update(payload as never).eq('id', editing.id).select().single() : await supabase.from(table).insert(payload as never).select().single()
      if (result.error) {
        window.alert(`Data gagal disimpan: ${result.error.message}`)
        return
      }
      const savedItem = result.data as { id: string; name?: string; code?: string; number?: string; kelurahan_id?: string; rw_id?: string }
      item = { id: savedItem.id, name: savedItem.name ?? savedItem.number ?? name, code: savedItem.code, kelurahanId: savedItem.kelurahan_id, rwId: savedItem.rw_id }
    }
    if (level === 'kelurahan') {
      const updatedKelurahan = editing ? kelurahan.map((current) => current.id === item.id ? item : current) : [...kelurahan, item]
      setKelurahan(updatedKelurahan)
    }
    if (level === 'rw') {
      let updatedRw = editing ? rw.map((current) => current.id === item.id ? item : current) : [...rw, item]
      // Re-sort RW after adding/editing
      updatedRw.sort((a, b) => {
        const kelurahanA = kelurahan.find((k: { id: string; name: string; code?: string }) => k.id === a.kelurahanId)?.name || ''
        const kelurahanB = kelurahan.find((k: { id: string; name: string; code?: string }) => k.id === b.kelurahanId)?.name || ''
        if (kelurahanA !== kelurahanB) return kelurahanA.localeCompare(kelurahanB)
        const numA = parseInt(a.name, 10) || 0
        const numB = parseInt(b.name, 10) || 0
        return numA - numB
      })
      setRw(updatedRw)
    }
    if (level === 'rt') {
      let updatedRt = editing ? rt.map((current) => current.id === item.id ? item : current) : [...rt, item]
      // Re-sort RT after adding/editing
      updatedRt.sort((a, b) => {
        const rwA = rw.find((r) => r.id === a.rwId)
        const rwB = rw.find((r) => r.id === b.rwId)
        const kelurahanA = kelurahan.find((k: { id: string; name: string; code?: string }) => k.id === rwA?.kelurahanId)?.name || ''
        const kelurahanB = kelurahan.find((k: { id: string; name: string; code?: string }) => k.id === rwB?.kelurahanId)?.name || ''
        if (kelurahanA !== kelurahanB) return kelurahanA.localeCompare(kelurahanB)
        if (rwA?.name !== rwB?.name) {
          const rwNumA = parseInt(rwA?.name || '0', 10) || 0
          const rwNumB = parseInt(rwB?.name || '0', 10) || 0
          return rwNumA - rwNumB
        }
        const rtNumA = parseInt(a.name, 10) || 0
        const rtNumB = parseInt(b.name, 10) || 0
        return rtNumA - rtNumB
      })
      setRt(updatedRt)
    }
    setFormOpen(false)
  }

  async function remove(item: Region) {
    const childCount = level === 'kelurahan' ? rw.filter((child) => child.kelurahanId === item.id).length : level === 'rw' ? rt.filter((child) => child.rwId === item.id).length : 0
    if (childCount) {
      window.alert(`Data tidak dapat dihapus. Hapus terlebih dahulu ${childCount} data ${level === 'kelurahan' ? 'RW' : 'RT'} yang terpetakan.`)
      return
    }
    if (!window.confirm(`Hapus ${level} ${item.name}?`)) return
    if (supabaseConfigured && supabase) {
      const table = level === 'kelurahan' ? 'kelurahan' : level
      const result = await supabase.from(table).delete().eq('id', item.id)
      if (result.error) {
        window.alert(`Data gagal dihapus: ${result.error.message}`)
        return
      }
    }
    if (level === 'kelurahan') setKelurahan(kelurahan.filter((current) => current.id !== item.id))
    if (level === 'rw') setRw(rw.filter((current) => current.id !== item.id))
    if (level === 'rt') setRt(rt.filter((current) => current.id !== item.id))
  }

  const parentName = (item: Region) => parents.find((parent) => parent.id === (item.kelurahanId ?? item.rwId))?.name ?? '-'
  const rtLocation = (item: Region) => {
    const rwItem = rw.find((current) => current.id === item.rwId)
    const kelurahanItem = kelurahan.find((current) => current.id === rwItem?.kelurahanId)
    return `RW ${rwItem?.name ?? '-'} · Kelurahan: ${kelurahanItem?.name ?? '-'}`
  }

  function exportExcel() {
    if (items.length === 0) {
      window.alert('Tidak ada data wilayah untuk diexport.')
      return
    }
    const header = ['Nama Wilayah', 'Keterangan']
    const rows = items.map((item) => {
      const nama = level === 'rw' ? `RW ${item.name}` : level === 'rt' ? `RT ${item.name}` : item.name
      const ket = level === 'kelurahan' ? `Kode: ${item.code}` : level === 'rt' ? rtLocation(item) : `Kelurahan: ${parentName(item)}`
      return [nama, ket]
    })
    const today = new Date().toISOString().slice(0, 10)
    exportToExcel({
      fileName: `wilayah_${level}_${today}.xlsx`,
      sheetName: `Wilayah ${level.toUpperCase()}`,
      header,
      rows,
    })
  }
  
  if (loading) {
    return <section className="master-page">
      <div className="page-heading">
        <div><p className="eyebrow">DATA MASTER</p><h1>Data Wilayah</h1><p>Kelola Kelurahan, RW, dan RT dengan hubungan wilayah yang terjaga.</p></div>
      </div>
      <div className="empty-state">
        <span>⌘</span>
        <h2>Memuat data wilayah...</h2>
      </div>
    </section>
  }
  
  return (
    <section className="master-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">DATA MASTER</p>
          <h1>Data Wilayah</h1>
          <p>Kelola Kelurahan, RW, dan RT dengan hubungan wilayah yang terjaga.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button className="secondary" onClick={exportExcel} type="button">Export Excel</button>
          <button className="primary" onClick={() => openForm()} type="button">+ Tambah {level}</button>
        </div>
      </div>

      <div className="region-tabs">
        {(['kelurahan', 'rw', 'rt'] as RegionLevel[]).map((tab) => (
          <button
            className={level === tab ? 'active' : ''}
            key={tab}
            onClick={() => {
              setLevel(tab)
              setFormOpen(false)
              setEditing(null)
              setSelectedKelurahanId('')
              setParentId('')
              setFilterKelurahanId('')
              setFilterRwId('')
            }}
            type="button"
          >
            {tab.toUpperCase()} <span>{tab === 'kelurahan' ? kelurahan.length : tab === 'rw' ? rw.length : rt.length}</span>
          </button>
        ))}
      </div>

      {(level === 'rw' || level === 'rt') && (
        <div className="region-form" style={{ padding: '16px', marginBottom: '18px' }}>
          <div className="region-form-fields" style={{ marginTop: 0 }}>
            <label>
              Filter Kelurahan
              <select value={filterKelurahanId} onChange={(e) => setFilterKelurahanId(e.target.value)}>
                <option value="">Semua Kelurahan</option>
                {kelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>

            {level === 'rt' && filterKelurahanId && (
              <label>
                Filter RW
                <select value={filterRwId} onChange={(e) => setFilterRwId(e.target.value)}>
                  <option value="">Semua RW</option>
                  {rw.filter((item) => item.kelurahanId === filterKelurahanId).map((item) => (
                    <option key={item.id} value={item.id}>RW {item.name}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      )}

      {formOpen && (
        <form className="region-form" onSubmit={save}>
          <strong>{editing ? 'Edit' : 'Tambah'} {level}</strong>
          <div className="region-form-fields">
            <label>Nama {level}
              <input name="name" defaultValue={editing?.name} placeholder={level === 'kelurahan' ? 'Nama kelurahan' : 'Contoh: 05'} required />
            </label>
            {level === 'kelurahan' && (
              <label>Kode wilayah
                <input name="code" defaultValue={editing?.code} placeholder="Kode kelurahan" required />
              </label>
            )}
            {level === 'rw' && (
              <label>Kelurahan
                <select value={parentId} onChange={(event) => setParentId(event.target.value)} required>
                  <option value="">Pilih kelurahan</option>
                  {kelurahan.map((parent) => <option key={parent.id} value={parent.id}>{parent.name}</option>)}
                </select>
              </label>
            )}
            {level === 'rt' && (
              <>
                <label>Kelurahan
                  <select value={selectedKelurahanId} onChange={(event) => { setSelectedKelurahanId(event.target.value); setParentId('') }} required>
                    <option value="">Pilih kelurahan</option>
                    {kelurahan.map((parent) => <option key={parent.id} value={parent.id}>{parent.name}</option>)}
                  </select>
                </label>
                <label>RW
                  <select value={parentId} onChange={(event) => setParentId(event.target.value)} disabled={!selectedKelurahanId} required>
                    <option value="">{selectedKelurahanId ? 'Pilih RW' : 'Pilih kelurahan terlebih dahulu'}</option>
                    {parents.map((parent) => <option key={parent.id} value={parent.id}>RW {parent.name}</option>)}
                  </select>
                </label>
              </>
            )}
          </div>
          <div className="form-actions">
            <button className="secondary" onClick={() => setFormOpen(false)} type="button">Kembali</button>
            <button className="primary" type="submit">Simpan</button>
          </div>
        </form>
      )}

      <div className="region-list">
        {items.length === 0 ? (
          <div className="empty-state">
            <span>⌘</span>
            <h2>Belum ada data</h2>
            <p>Tambahkan {level} untuk mulai membangun wilayah kerja.</p>
          </div>
        ) : (
          <div className="data-table-container">
          <table className="data-table pangan-table">
              <thead>
                <tr>
                  <th>Nama Wilayah</th>
                  <th>Keterangan</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{level === 'rw' ? `RW ${item.name}` : level === 'rt' ? `RT ${item.name}` : item.name}</strong></td>
                    <td><small>{level === 'kelurahan' ? `Kode: ${item.code}` : level === 'rt' ? rtLocation(item) : `Kelurahan: ${parentName(item)}`}</small></td>
                    <td>
                      <div className="row-actions">
                        <button className="edit-button btn-edit" onClick={() => openForm(item)} type="button">Edit</button>
                        <button className="delete-button btn-delete" onClick={() => remove(item)} type="button">Hapus</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}

// ===================== BERANDA / DASHBOARD INFORMASI (REAL-TIME) =====================
const DASH_REFRESH_MS = 60000

type DashboardAccess = Record<keyof ModuleAccess, boolean> & { laporan: boolean; laporan_dbd: boolean }

type DashEntryLite = { id: string; entryNumber: number; entryDate: string; kelurahanId: string; rwId: string }

type DashCardLite = { entryId: string; totalJiwa: number; jiwaMenetap: number; jamban: number }

type DashCkgExam = {
  examDate: string
  participantId: string
  posyanduId: string
  kelurahanId: string
  patientTarget: string
  weightKg: number | null
  bpSistolik: number | null
  bpDiastolik: number | null
  bloodSugarResult: number | null
  ageYears: number | null
  independenceLevel: string
  elderlyScreening: string
}

type DashCkgAnak = {
  examDate: string
  childId: string
  posyanduId: string
  kelurahanId: string
  patientTarget: string
  measured: boolean
  screened: boolean
  riskFinding: boolean
}

type DashSummary = {
  entries: DashEntryLite[]
  cards: DashCardLite[]
  kk: number
  jiwa: number
  jiwaMenetap: number
  jamban: number
  water: WaterQualityTest[]
  air: AirQualityTest[]
  food: FoodInspectionResult[]
  ckg: DashCkgExam[]
  ckgParticipants: { id: string; birthDate: string }[]
  ckgPosyandu: { id: string; name: string; wilayah: string; kaderId: string }[]
  ckgAnak: DashCkgAnak[]
  ckgAnakChildren: number
  users: number
  abj: AbjReport[]
  dbd: DbdReport[]
}

type DashBadge = { cls: 'ok' | 'warn' | 'bad' | 'neutral'; label: string }

type DashMonth = { start: number; end: number; label: string }

function dashEmptySummary(): DashSummary {
  return { entries: [], cards: [], kk: 0, jiwa: 0, jiwaMenetap: 0, jamban: 0, water: [], air: [], food: [], ckg: [], ckgParticipants: [], ckgPosyandu: [], ckgAnak: [], ckgAnakChildren: 0, users: 0, abj: [], dbd: [] }
}

function dashNum(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function dashMean(values: number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((sum, item) => sum + item, 0) / values.length
}

function dashDateMs(value?: string | null): number {
  if (!value) return 0
  const parsed = new Date(value).getTime()
  return Number.isNaN(parsed) ? 0 : parsed
}

// Batas awal & akhir tahun berjalan (1 Januari s.d 31 Desember tahun yang sama)
function dashStartYear(ms: number): number {
  const date = new Date(ms)
  return new Date(date.getFullYear(), 0, 1).getTime()
}

function dashEndYear(ms: number): number {
  const date = new Date(ms)
  return new Date(date.getFullYear() + 1, 0, 1).getTime()
}

function dashIsPositive(value: unknown): boolean {
  const text = String(value ?? '').trim().toLowerCase()
  return text === 'positif' || text === 'positive' || text === '1' || text === '+'
}

function dashInMonth(ms: number, month: DashMonth): boolean {
  return ms > 0 && ms >= month.start && ms < month.end
}

// Daftar bulan dari Januari tahun berjalan s.d bulan berjalan
function dashYearMonths(baseMs: number): DashMonth[] {
  const now = new Date(baseMs)
  const months: DashMonth[] = []
  for (let month = 0; month <= now.getMonth(); month++) {
    const start = new Date(now.getFullYear(), month, 1)
    const end = new Date(now.getFullYear(), month + 1, 1)
    months.push({
      start: start.getTime(),
      end: end.getTime(),
      label: start.toLocaleDateString('id-ID', { month: 'short' }),
    })
  }
  return months
}

function dashFormatTime(date: Date): string {
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
}

function dashFormatDate(ms: number): string {
  if (!ms) return '-'
  return new Date(ms).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
}

function Dashboard({ view, setView, access, profile, pkmInfo, kelurahan, locations }: {
  view: View
  setView: (view: View) => void
  access: DashboardAccess
  profile: UserProfile | null
  pkmInfo: PKMInfo | null
  kelurahan: Region[]
  locations: Location[]
}) {
  const profileId = profile?.id ?? null
  const profileRole = profile?.role ?? null
  const [summary, setSummary] = useState<DashSummary | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [loadErrors, setLoadErrors] = useState<string[]>([])
  // Waktu dihitung saat pengambilan data (bukan saat render) agar render tetap murni
  const [nowMs, setNowMs] = useState(0)
  const [greeting, setGreeting] = useState('Selamat pagi')

  // Ambil ringkasan semua modul secara paralel (Supabase + Google Sheet)
  const loadSummary = useCallback(async () => {
    setRefreshing(true)
    const failed: string[] = []
    const next = dashEmptySummary()
    const isKader = profileRole === 'kader'
    const jobs: Promise<void>[] = []
    const client = supabase

    if (supabaseConfigured && client) {
      const db = client

      // 1) Entry data (jumlah rumah, KK, jiwa, jamban)
      jobs.push((async () => {
        try {
          // Paginasi agar tidak terpotong limit 1.000 baris/query Supabase.
          const rows = await fetchAllRows(
            'entries',
            'id, entry_number, entry_date, kelurahan_id, rw_id',
            (q) => (isKader && profileId ? q.eq('officer_id', profileId) : q),
            { column: 'entry_date' },
          )
          next.entries = rows.map((row: any) => ({
            id: String(row.id),
            entryNumber: Number(row.entry_number) || 0,
            entryDate: row.entry_date ?? '',
            kelurahanId: row.kelurahan_id ?? '',
            rwId: row.rw_id ?? '',
          }))
          if (next.entries.length > 0) {
            // Dipecah per 100 id + dipaginasi; kirim 1.000+ id sekaligus membuat
            // URL terlalu panjang dan menghasilkan error "Entry Data".
            const cards = await fetchInBatches('family_cards', 'entry_id', next.entries.map((entry) => entry.id))
            next.cards = cards.map((row: any) => ({
              entryId: String(row.entry_id ?? ''),
              totalJiwa: Number(row.total_jiwa) || 0,
              jiwaMenetap: Number(row.jiwa_menetap) || 0,
              jamban: Number(row.jamban_count) || 0,
            }))
          }
        } catch {
          failed.push('Entry Data')
        }
      })())

      // 2) Uji kualitas air
      jobs.push((async () => {
        try {
          const rows = await fetchAllRows(
            'water_quality_tests',
            '*',
            (q) => (isKader && profileId ? q.eq('officer_id', profileId) : q),
            { column: 'test_date' },
          )
          next.water = rows.map((row: any) => mapWaterQualityTestRow(row))
        } catch {
          failed.push('Uji Air')
        }
      })())

      // 3) Uji kualitas udara
      jobs.push((async () => {
        try {
          const rows = await fetchAllRows(
            'air_quality_tests',
            '*',
            (q) => (isKader && profileId ? q.eq('officer_id', profileId) : q),
            { column: 'test_date' },
          )
          next.air = rows.map((row: any) => mapAirQualityTestRow(row))
        } catch {
          failed.push('Uji Udara')
        }
      })())

      // 4) Hasil pemeriksaan pangan
      jobs.push((async () => {
        try {
          const rows = await fetchAllRows(
            'food_inspection_results',
            '*',
            (q) => (isKader && profileId ? q.eq('officer_id', profileId) : q),
            { column: 'entry_date' },
          )
          next.food = rows.map((row: any) => mapFoodInspectionRow(row))
        } catch {
          failed.push('Hasil Pangan')
        }
      })())

      // 4b) CKG & POSBINDU — tanpa filter created_by di klien: RLS yang membatasi
      // (kader melihat data miliknya + data pada posyandu yang dipetakan ke dirinya).
      jobs.push((async () => {
        try {
          const [examRows, partRows, posRows] = await Promise.all([
            fetchAllRows('posyandu_examinations', '*', undefined, { column: 'exam_date' }),
            fetchAllRows('posyandu_participants', 'id, birth_date', undefined, { column: 'birth_date' }),
            fetchAllRows('posyandu', 'id, name, wilayah, kader_id', undefined, { column: 'name' }),
          ])
          next.ckg = examRows.map((row: any) => ({
            examDate: row.exam_date ?? '',
            participantId: String(row.participant_id ?? ''),
            posyanduId: String(row.posyandu_id ?? ''),
            kelurahanId: row.kelurahan_id ?? '',
            patientTarget: String(row.patient_target ?? ''),
            weightKg: dashNum(row.weight_kg),
            bpSistolik: dashNum(row.bp_sistolik),
            bpDiastolik: dashNum(row.bp_diastolik),
            bloodSugarResult: dashNum(row.blood_sugar_result),
            ageYears: dashNum(row.age_years),
            independenceLevel: String(row.independence_level ?? ''),
            elderlyScreening: String(row.elderly_screening_result ?? ''),
          }))
          next.ckgParticipants = partRows.map((row: any) => ({
            id: String(row.id),
            birthDate: String(row.birth_date ?? ''),
          }))
          next.ckgPosyandu = posRows.map((row: any) => ({
            id: String(row.id),
            name: String(row.name ?? ''),
            wilayah: String(row.wilayah ?? ''),
            kaderId: String(row.kader_id ?? ''),
          }))
        } catch {
          failed.push('CKG & POSBINDU')
        }
      })())

      // 4c) CKG & POSYANDU (anak) — RLS membatasi sesuai akses & mapping kader.
      jobs.push((async () => {
        try {
          const [visitRows, childRows] = await Promise.all([
            fetchAllRows('ckg_visits', '*', undefined, { column: 'exam_date' }),
            fetchAllRows('ckg_children', 'id', undefined, { column: 'id' }),
          ])
          const screeningKeys = [
            'blood_sugar_history', 'disability_status', 'leprosy_status', 'frambusia_status', 'scabies_status',
            'hearing_ability', 'vision_ability', 'cerumen_impaction', 'ear_infection', 'eye_condition',
            'caries_count', 'cough_status', 'weight_loss_2mo', 'prolonged_fever', 'lethargic',
            'lymph_node_enlargement', 'chest_xray',
          ]
          next.ckgAnak = ((visitRows ?? []) as any[])
            .filter((row) => row.status !== 'draft')
            .map((row: any) => ({
              examDate: row.exam_date ?? '',
              childId: String(row.child_id ?? ''),
              posyanduId: String(row.posyandu_id ?? ''),
              kelurahanId: row.kelurahan_id ?? '',
              patientTarget: String(row.patient_target ?? ''),
              measured: (row.body_length_cm !== null && row.body_length_cm !== undefined && row.body_length_cm !== '')
                || (row.weight_kg !== null && row.weight_kg !== undefined && row.weight_kg !== ''),
              screened: screeningKeys.some((key) => row[key] !== null && row[key] !== undefined && row[key] !== ''),
              riskFinding: (Number(row.caries_count ?? 0) > 0)
                || row.cough_status === 'Ya - > 2 Minggu'
                || row.cough_status === 'Ya - < 2 Minggu',
            }))
          next.ckgAnakChildren = (childRows ?? []).length
        } catch {
          failed.push('CKG & POSYANDU (Anak)')
        }
      })())

      // 5) Jumlah pengguna (kader & relawan)
      if (!isKader) {
        jobs.push((async () => {
          try {
            const { count, error } = await db.from('profiles').select('id', { count: 'exact', head: true })
            if (error) throw error
            next.users = count ?? 0
          } catch {
            failed.push('Pengguna')
          }
        })())
      }
    }

    // 6) Laporan jentik (ABJ) & 7) Laporan DBD dari Google Sheet
    if (!isKader) {
      jobs.push((async () => {
        try {
          // Mode demo: pakai data dummy lokal, tanpa fetch ke Google Sheet asli.
          if (isDemoSessionActive()) {
            next.abj = parseAbjRows(parseCsv(DEMO_ABJ_SHEET_CSV))
          } else {
            const response = await fetch(ABJ_SHEET_CSV_URL)
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            next.abj = parseAbjRows(parseCsv(await response.text()))
          }
        } catch {
          failed.push('Laporan Jentik')
        }
      })())
      jobs.push((async () => {
        try {
          // Mode demo: pakai data dummy lokal, tanpa fetch ke Google Sheet asli.
          if (isDemoSessionActive()) {
            next.dbd = parseDbdRows(parseCsv(DEMO_DBD_SHEET_CSV))
          } else {
            const response = await fetch(DBD_SHEET_CSV_URL)
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            next.dbd = parseDbdRows(parseCsv(await response.text()))
          }
        } catch {
          failed.push('Laporan DBD')
        }
      })())
    }

    await Promise.all(jobs)
    const loadedAt = Date.now()
    const loadedHour = new Date(loadedAt).getHours()
    setSummary(next)
    setLastUpdated(new Date(loadedAt))
    setNowMs(loadedAt)
    setGreeting(loadedHour < 10 ? 'Selamat pagi' : loadedHour < 15 ? 'Selamat siang' : loadedHour < 18 ? 'Selamat sore' : 'Selamat malam')
    setLoadErrors(failed)
    setRefreshing(false)
  }, [profileId, profileRole])

  // Muat saat pertama tampil, refresh tiap 60 detik dan saat jendela kembali fokus
  useEffect(() => {
    void loadSummary()
    const timer = window.setInterval(() => { void loadSummary() }, DASH_REFRESH_MS)
    const handleFocus = () => { void loadSummary() }
    window.addEventListener('focus', handleFocus)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', handleFocus)
    }
  }, [loadSummary])

  // ===================== Perhitungan ringkasan & analisa =====================
  // Rentang waktu beranda: tahun berjalan (1 Januari s.d hari ini)
  const raw = summary ?? dashEmptySummary()
  const yearStart = dashStartYear(nowMs)
  const yearEnd = dashEndYear(nowMs)
  const inYear = (ms: number) => ms > 0 && ms >= yearStart && ms < yearEnd
  const data: DashSummary = {
    entries: raw.entries.filter((item) => inYear(dashDateMs(item.entryDate))),
    water: raw.water.filter((item) => inYear(dashDateMs(item.testDate))),
    air: raw.air.filter((item) => inYear(dashDateMs(item.testDate))),
    food: raw.food.filter((item) => inYear(dashDateMs(item.entryDate))),
    ckg: raw.ckg.filter((item) => inYear(dashDateMs(item.examDate))),
    ckgAnak: raw.ckgAnak.filter((item) => inYear(dashDateMs(item.examDate))),
    ckgAnakChildren: raw.ckgAnakChildren,
    ckgParticipants: raw.ckgParticipants,
    ckgPosyandu: raw.ckgPosyandu,
    abj: raw.abj.filter((item) => inYear(item.dateMs)),
    dbd: raw.dbd.filter((item) => inYear(item.dateMs)),
    cards: raw.cards,
    kk: 0,
    jiwa: 0,
    jiwaMenetap: 0,
    jamban: 0,
    users: raw.users,
  }
  const yearEntryIds = new Set(data.entries.map((item) => item.id))
  for (const card of raw.cards) {
    if (!yearEntryIds.has(card.entryId)) continue
    data.kk += 1
    data.jiwa += card.totalJiwa
    data.jiwaMenetap += card.jiwaMenetap
    data.jamban += card.jamban
  }

  // Label rentang waktu tahun berjalan, contoh: "Jan–Sep 2026" dan "01 Jan 2026 – 23 Sep 2026"
  const yearLabel = `${new Date(yearStart).toLocaleDateString('id-ID', { month: 'short' })}–${new Date(nowMs).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })}`
  const periodLabel = `${dashFormatDate(yearStart)} – ${dashFormatDate(nowMs)}`

  const entryTotal = data.entries.length
  const waterTotal = data.water.length
  const airTotal = data.air.length
  const foodTotal = data.food.length
  const ckgTotal = data.ckg.length
  const abjTotal = data.abj.length
  const dbdTotal = data.dbd.length

  // --- Analisa kualitas air: pH 6,5-8,5, kekeruhan <=5 NTU, TDS <=1000, bebas E.coli ---
  const phList: number[] = []
  let waterChecked = 0
  let waterOk = 0
  for (const item of data.water) {
    const checks: boolean[] = []
    const ph = dashNum(item.phValue)
    if (ph !== null) {
      phList.push(ph)
      checks.push(ph >= 6.5 && ph <= 8.5)
    }
    const turbidity = dashNum(item.turbidityValue)
    if (turbidity !== null) checks.push(turbidity <= 5)
    const tds = dashNum(item.tdsValue)
    if (tds !== null) checks.push(tds <= 1000)
    if (item.eColiValue !== undefined && item.eColiValue !== null && String(item.eColiValue) !== '') {
      checks.push(!dashIsPositive(item.eColiValue))
    }
    if (checks.length > 0) {
      waterChecked += 1
      if (checks.every(Boolean)) waterOk += 1
    }
  }
  const avgPh = dashMean(phList)
  const waterPct = waterChecked > 0 ? Math.round((waterOk / waterChecked) * 100) : null
  const waterBadge: DashBadge = waterPct === null
    ? { cls: 'neutral', label: 'BELUM ADA DATA' }
    : waterPct >= 90
      ? { cls: 'ok', label: 'LAYAK' }
      : waterPct >= 70
        ? { cls: 'warn', label: 'PERLU EVALUASI' }
        : { cls: 'bad', label: 'TIDAK LAYAK' }

  // --- Analisa kualitas udara: PM2.5, PM10, kebisingan dibanding ambang acuan ---
  const pm25List: number[] = []
  const pm10List: number[] = []
  const noiseList: number[] = []
  for (const item of data.air) {
    for (const value of [item.pm25_1, item.pm25_2, item.pm25_3]) {
      const parsed = dashNum(value)
      if (parsed !== null) pm25List.push(parsed)
    }
    for (const value of [item.pm10_1, item.pm10_2, item.pm10_3]) {
      const parsed = dashNum(value)
      if (parsed !== null) pm10List.push(parsed)
    }
    for (const value of [item.noise1, item.noise2, item.noise3]) {
      const parsed = dashNum(value)
      if (parsed !== null) noiseList.push(parsed)
    }
  }
  const avgPm25 = dashMean(pm25List)
  const avgPm10 = dashMean(pm10List)
  const avgNoise = dashMean(noiseList)
  const airSampleCount = pm25List.length + pm10List.length + noiseList.length
  const airOver = pm25List.filter((value) => value > 55).length
    + pm10List.filter((value) => value > 80).length
    + noiseList.filter((value) => value > 55).length
  const airWithin = (avgPm25 === null || avgPm25 <= 55)
    && (avgPm10 === null || avgPm10 <= 80)
    && (avgNoise === null || avgNoise <= 55)
  const airBadge: DashBadge = airSampleCount === 0
    ? { cls: 'neutral', label: 'BELUM ADA DATA' }
    : airWithin
      ? { cls: 'ok', label: 'BAIK' }
      : { cls: 'warn', label: 'PERLU PERHATIAN' }

  // --- Analisa pangan: sampel terindikasi bahan berbahaya ---
  const foodParams = ['boraks', 'formalin', 'rodaminB', 'metanilYellow', 'eColi'] as const
  const foodParamLabels: Record<(typeof foodParams)[number], string> = {
    boraks: 'Boraks',
    formalin: 'Formalin',
    rodaminB: 'Rhodamin B',
    metanilYellow: 'Metanil Yellow',
    eColi: 'E-coli',
  }
  const foodPositive: Record<(typeof foodParams)[number], number> = { boraks: 0, formalin: 0, rodaminB: 0, metanilYellow: 0, eColi: 0 }
  let foodSamples = 0
  let foodSamplesPositive = 0
  for (const inspection of data.food) {
    for (const sample of inspection.samples) {
      foodSamples += 1
      let hasPositive = false
      for (const param of foodParams) {
        if (dashIsPositive(sample[param])) {
          foodPositive[param] += 1
          hasPositive = true
        }
      }
      if (hasPositive) foodSamplesPositive += 1
    }
  }
  const foodLulus = data.food.filter((item) => item.overallStatus === 'Lulus').length
  const foodSafePct = foodSamples > 0 ? Math.round(((foodSamples - foodSamplesPositive) / foodSamples) * 100) : null
  const foodFindings = foodParams
    .filter((param) => foodPositive[param] > 0)
    .map((param) => `${foodParamLabels[param]} ${foodPositive[param]}`)
    .join(' · ')
  const foodBadge: DashBadge = foodSamples === 0
    ? { cls: 'neutral', label: 'BELUM ADA DATA' }
    : foodSamplesPositive === 0
      ? { cls: 'ok', label: 'SEMUA AMAN' }
      : { cls: 'bad', label: 'ADA TEMUAN' }

  // --- Analisa jentik: ABJ (target nasional minimal 80%) ---
  const abjDiperiksa = data.abj.reduce((sum, item) => sum + item.diperiksa, 0)
  const abjPositif = data.abj.reduce((sum, item) => sum + item.positif, 0)
  const abjNegatif = data.abj.reduce((sum, item) => sum + item.negatif, 0)
  const abjPct = abjDiperiksa > 0 ? (abjNegatif / abjDiperiksa) * 100 : null
  const abjBadge: DashBadge = abjPct === null
    ? { cls: 'neutral', label: 'BELUM ADA DATA' }
    : abjPct >= 80
      ? { cls: 'ok', label: 'TARGET TERCAPAI' }
      : abjPct >= 60
        ? { cls: 'warn', label: 'PERLU PERHATIAN' }
        : { cls: 'bad', label: 'KRITIS' }

  // --- Analisa DBD: kasus, kesembuhan, CFR ---
  const dbdSembuh = data.dbd.filter((item) => item.kondisi.toLowerCase().includes('sembuh')).length
  const dbdMeninggal = data.dbd.filter((item) => item.kondisi.toLowerCase().includes('meninggal')).length
  const dbdCfr = dbdTotal > 0 ? (dbdMeninggal / dbdTotal) * 100 : null
  const dbdBadge: DashBadge = dbdTotal === 0
    ? { cls: 'neutral', label: 'BELUM ADA KASUS' }
    : { cls: 'warn', label: `${dbdTotal} KASUS TAHUN INI` }

  // --- Analisa CKG & POSBINDU ---
  const ckgBirthById = new Map(raw.ckgParticipants.map((p) => [p.id, p.birthDate]))
  const ckgAgeYears = (item: DashCkgExam): number | null => {
    if (item.ageYears !== null) return item.ageYears
    const birth = ckgBirthById.get(item.participantId) ?? ''
    return birth && item.examDate ? (posyanduAgeParts(birth, item.examDate)?.years ?? null) : null
  }
  const ckgParticipantIds = new Set(data.ckg.map((item) => item.participantId).filter(Boolean))
  // Peserta unik dari semua pemeriksaan yang terlihat (semua periode) — konsisten
  // dengan cakupan RLS; untuk kader tidak ikut menghitung peserta kelurahan lain.
  const ckgParticipantsAllTime = new Set(raw.ckg.map((item) => item.participantId).filter(Boolean)).size
  const ckgPosyanduIds = new Set(data.ckg.map((item) => item.posyanduId).filter(Boolean))
  const ckgBaru = data.ckg.filter((item) => item.patientTarget === 'Baru').length
  const ckgLama = data.ckg.filter((item) => item.patientTarget === 'Lama').length
  const ckgLansia = data.ckg.filter((item) => (ckgAgeYears(item) ?? -1) >= 60)
  const ckgSistTinggi = data.ckg.filter((item) => (item.bpSistolik ?? -1) >= 140).length
  const ckgGulaTinggi = data.ckg.filter((item) => (item.bloodSugarResult ?? -1) >= 200).length
  const ckgAvgBb = dashMean(data.ckg.map((item) => item.weightKg).filter((v): v is number => v !== null))
  const ckgRujuk = ckgLansia.filter((item) => item.elderlyScreening === 'Rujuk').length
  const ckgBadge: DashBadge = ckgTotal === 0
    ? { cls: 'neutral', label: 'BELUM ADA DATA' }
    : ckgSistTinggi > 0 || ckgGulaTinggi > 0
      ? { cls: 'warn', label: 'ADA RISIKO TERDETEKSI' }
      : { cls: 'ok', label: 'TERPANTAU BAIK' }
  // Jumlah posyandu dalam cakupan pengguna (kader: yang dipetakan ke dirinya /
  // belum dipetakan di wilayahnya; lainnya: semua master).
  const ckgPosyanduScoped = profileRole === 'kader' && profileId
    ? raw.ckgPosyandu.filter((p) => {
        const kelName = profile?.kelurahanId ? kelurahan.find((k) => k.id === profile.kelurahanId)?.name ?? '' : ''
        const inWilayah = !kelName || p.wilayah.toLowerCase() === kelName.toLowerCase()
        return inWilayah && (!p.kaderId || p.kaderId === profileId)
      }).length
    : raw.ckgPosyandu.length

  // --- Analisa CKG & POSYANDU (anak): kunjungan final tahun berjalan ---
  const ckgAnakTotal = data.ckgAnak.length
  const ckgAnakIds = new Set(data.ckgAnak.map((item) => item.childId).filter(Boolean))
  const ckgAnakPosyanduIds = new Set(data.ckgAnak.map((item) => item.posyanduId).filter(Boolean))
  const ckgAnakBaru = data.ckgAnak.filter((item) => item.patientTarget === 'Baru').length
  const ckgAnakLama = data.ckgAnak.filter((item) => item.patientTarget === 'Lama').length
  const ckgAnakDiukur = new Set(data.ckgAnak.filter((item) => item.measured).map((item) => item.childId)).size
  const ckgAnakSkrining = new Set(data.ckgAnak.filter((item) => item.screened).map((item) => item.childId)).size
  const ckgAnakTemuan = data.ckgAnak.filter((item) => item.riskFinding).length
  const ckgAnakBadge: DashBadge = ckgAnakTotal === 0
    ? { cls: 'neutral', label: 'BELUM ADA DATA' }
    : ckgAnakTemuan > 0
      ? { cls: 'warn', label: 'ADA TEMUAN SKRINING' }
      : { cls: 'ok', label: 'TERPANTAU BAIK' }

  // --- Tren tahun berjalan (Januari s.d bulan berjalan) ---
  const months = dashYearMonths(nowMs)
  const activityByMonth = months.map((month) =>
    data.entries.filter((item) => dashInMonth(dashDateMs(item.entryDate), month)).length
    + data.water.filter((item) => dashInMonth(dashDateMs(item.testDate), month)).length
    + data.air.filter((item) => dashInMonth(dashDateMs(item.testDate), month)).length
    + data.food.filter((item) => dashInMonth(dashDateMs(item.entryDate), month)).length
    + (access.posyandu ? data.ckg.filter((item) => dashInMonth(dashDateMs(item.examDate), month)).length : 0)
    + (access.ckg_posyandu ? data.ckgAnak.filter((item) => dashInMonth(dashDateMs(item.examDate), month)).length : 0),
  )
  const jentikByMonth = months.map((month) =>
    data.abj.filter((item) => dashInMonth(item.dateMs, month)).reduce((sum, item) => sum + item.positif, 0),
  )
  const dbdByMonth = months.map((month) => data.dbd.filter((item) => dashInMonth(item.dateMs, month)).length)
  const maxActivity = Math.max(1, ...activityByMonth)
  const maxCases = Math.max(1, ...jentikByMonth, ...dbdByMonth)

  // --- Helper nama wilayah & lokasi ---
  const kelNameById = (id?: string) => (id ? kelurahan.find((region) => region.id === id)?.name : undefined)
  const locationKelName = (id?: string) => {
    const location = locations.find((item) => item.id === id)
    return location?.kelurahanId ? kelNameById(location.kelurahanId) : undefined
  }

  // --- Sebaran aktivitas per kelurahan (top 5) ---
  const kelCount = new Map<string, number>()
  const countKel = (name?: string) => {
    const key = String(name ?? '').trim().toUpperCase()
    if (!key) return
    kelCount.set(key, (kelCount.get(key) ?? 0) + 1)
  }
  data.entries.forEach((item) => countKel(kelNameById(item.kelurahanId)))
  data.food.forEach((item) => countKel(kelNameById(item.kelurahanId)))
  if (access.posyandu) data.ckg.forEach((item) => countKel(kelNameById(item.kelurahanId)))
  if (access.ckg_posyandu) data.ckgAnak.forEach((item) => countKel(kelNameById(item.kelurahanId)))
  data.water.forEach((item) => countKel(locationKelName(item.locationId)))
  data.air.forEach((item) => countKel(locationKelName(item.locationId)))
  if (access.laporan) data.abj.forEach((item) => countKel(item.kelurahan))
  if (access.laporan_dbd) data.dbd.forEach((item) => countKel(item.kelurahan))
  const topKel = Array.from(kelCount, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
  const maxKel = topKel.length > 0 ? topKel[0].count : 1
  // Label sebaran mengikuti jumlah kelurahan yang benar-benar punya data (maks. 5 ditampilkan)
  const distSubtitle = kelCount.size === 0
    ? 'Belum ada aktivitas per kelurahan.'
    : kelCount.size > topKel.length
      ? `${topKel.length} dari ${kelCount.size} kelurahan dengan aktivitas pendataan & pelaporan terbanyak`
      : `${kelCount.size} kelurahan dengan aktivitas pendataan & pelaporan terbanyak`

  // --- Sapaan & info umum ---
  const pkmName = pkmInfo?.namaPkm || 'PKM Padasuka'
  const firstName = (profile?.fullName || 'Syifa').split(' ')[0]
  // Kader: sertakan nama posyandu yang diambil dari username akun
  // (mis. Melati1P@sigesit.local -> Posyandu Melati1P).
  const posyanduName = profileRole === 'kader' ? (profile?.username?.trim() || '') : ''

  // Daftar modul pada tagline mengikuti akses pengguna.
  // Akses kader: "Entry Data, Jentik dan DBD" — tanpa Uji Air, Uji Udara, dan Pangan.
  const taglineModules = profileRole === 'kader'
    ? ['Entry Data', ...((access.posyandu) ? ['CKG & POSBINDU'] : []), ...((access.ckg_posyandu) ? ['CKG & POSYANDU'] : []), 'Jentik', 'DBD']
    : [
        ...(access.entry ? ['Entry'] : []),
        ...(access.posyandu ? ['CKG & POSBINDU'] : []),
        ...(access.ckg_posyandu ? ['CKG & POSYANDU'] : []),
        ...(access.uji_air ? ['Uji Air'] : []),
        ...(access.uji_udara ? ['Uji Udara'] : []),
        ...(access.pangan ? ['Pangan'] : []),
        'Jentik',
        'DBD',
      ]
  // Kader: "Entry Data, Jentik dan DBD" (tanpa koma sebelum "dan");
  // selain kader: "…, Jentik, dan DBD".
  const taglineList = taglineModules.length > 2
    ? `${taglineModules.slice(0, -1).join(', ')}${profileRole === 'kader' ? '' : ','} dan ${taglineModules[taglineModules.length - 1]}`
    : taglineModules.join(' dan ')

  if (view !== 'beranda') return <section className="master-page"><div className="page-heading"><div><p className="eyebrow">DATA MASTER</p><h1>{view === 'wilayah' ? 'Data Wilayah' : view === 'pengguna' ? 'Pengguna Kader & Relawan' : view === 'lokasi' ? 'Data Lokasi' : view === 'uji_air' ? 'Uji Kualitas Air' : view === 'uji_udara' ? 'Uji Kualitas Udara' : view === 'pangan' ? 'Hasil Pemeriksaan Pangan/Makanan' : 'Entry Data'}</h1><p>Kelola data yang digunakan oleh seluruh petugas lapangan.</p></div></div></section>

  return <>
    <div className="page-heading dashboard-heading">
      <div>
        <p className="eyebrow">DASHBOARD INFORMASI</p>
        <h1>{greeting}, {firstName}{posyanduName ? ` Posyandu ${posyanduName}` : ''}.</h1>
        <p>Ringkasan real-time wilayah kerja {pkmName} — periode {periodLabel}. {taglineList} dalam satu layar.</p>
      </div>
      <div className="dash-toolbar">
        <button className="secondary" onClick={() => void loadSummary()} disabled={refreshing} type="button">{refreshing ? '⟳ Memperbarui…' : '⟳ Muat Ulang'}</button>
      </div>
    </div>

    {loadErrors.length > 0 && (
      <div className="error-message">Sebagian sumber data belum bisa dimuat: {loadErrors.join(', ')}. Tekan “⟳ Muat Ulang” untuk mencoba lagi.</div>
    )}

    {summary === null ? (
      <div className="empty-state"><span>📊</span><h2>Memuat ringkasan data…</h2><p>Mengambil data terbaru dari Supabase dan Google Sheet.</p></div>
    ) : <>
      {/* Status pembaruan */}
      <div className="status-banner">
        <div className="status-item">
          <span className={`status-dot ${lastUpdated ? 'synced' : 'pending'}`} />
          <span>{lastUpdated ? `Data diperbarui ${dashFormatTime(lastUpdated)} WIB` : 'Memuat data…'}</span>
        </div>
        <div className="status-item">
          <span className="status-dot synced" />
          <span>Refresh otomatis tiap 60 detik</span>
        </div>
        <div className="status-item">
          <span className={`status-dot ${loadErrors.length > 0 ? 'pending' : 'synced'}`} />
          <span>{loadErrors.length > 0 ? `${loadErrors.length} sumber data bermasalah` : 'Semua sumber data tersinkron'}</span>
        </div>
        <div className="status-item">
          <span className="status-dot synced" />
          <span>Periode {periodLabel}</span>
        </div>
      </div>

      {/* Grid statistik utama */}
      <div className="stat-grid">
        {access.entry && <article className="stat-card clickable" onClick={() => setView('entry')}>
          <span className="stat-icon gold">⌂</span>
          <div>
            <p>Rumah Terdata</p>
            <strong>{entryTotal}</strong>
            <small>Tahun berjalan · {yearLabel}</small>
          </div>
        </article>}
        {access.entry && <article className="stat-card clickable" onClick={() => setView('entry')}>
          <span className="stat-icon teal">👥</span>
          <div>
            <p>Populasi Terdata</p>
            <strong>{data.jiwa}</strong>
            <small>{data.kk} KK · {data.jiwaMenetap} menetap · {data.jamban} jamban</small>
          </div>
        </article>}
        {access.uji_air && <article className="stat-card clickable" onClick={() => setView('uji_air')}>
          <span className="stat-icon cyan">💧</span>
          <div>
            <p>Uji Kualitas Air</p>
            <strong>{waterTotal}</strong>
            <small>Tahun berjalan · {yearLabel}</small>
          </div>
        </article>}
        {access.uji_udara && <article className="stat-card clickable" onClick={() => setView('uji_udara')}>
          <span className="stat-icon purple">🌬️</span>
          <div>
            <p>Uji Kualitas Udara</p>
            <strong>{airTotal}</strong>
            <small>Tahun berjalan · {yearLabel}</small>
          </div>
        </article>}
        {access.pangan && <article className="stat-card clickable" onClick={() => setView('pangan')}>
          <span className="stat-icon green">🍱</span>
          <div>
            <p>Hasil Pangan/Makanan</p>
            <strong>{foodTotal}</strong>
            <small>Tahun berjalan · {yearLabel}</small>
          </div>
        </article>}
        {access.posyandu && <article className="stat-card clickable" onClick={() => setView('posyandu')}>
          <span className="stat-icon coral">🩺</span>
          <div>
            <p>Pemeriksaan CKG &amp; POSBINDU</p>
            <strong>{ckgTotal}</strong>
            <small>{ckgParticipantIds.size} peserta · {ckgPosyanduIds.size} posyandu aktif · {yearLabel}</small>
          </div>
        </article>}
        {access.ckg_posyandu && <article className="stat-card clickable" onClick={() => setView('ckg_posyandu')}>
          <span className="stat-icon teal">🧒</span>
          <div>
            <p>Anak CKG &amp; POSYANDU</p>
            <strong>{ckgAnakIds.size}</strong>
            <small>{ckgAnakTotal} kunjungan · {ckgAnakPosyanduIds.size} posyandu · {yearLabel}</small>
          </div>
        </article>}
        {access.lokasi && <article className="stat-card clickable" onClick={() => setView('lokasi')}>
          <span className="stat-icon blue">📍</span>
          <div>
            <p>Lokasi Terdaftar</p>
            <strong>{locations.length}</strong>
            <small>Titik pengamatan aktif</small>
          </div>
        </article>}
        {access.pengguna && <article className="stat-card clickable" onClick={() => setView('pengguna')}>
          <span className="stat-icon coral">👥</span>
          <div>
            <p>Kader & Relawan</p>
            <strong>{data.users}</strong>
            <small>Petugas terdaftar</small>
          </div>
        </article>}
        {access.laporan && <article className="stat-card clickable" onClick={() => setView('laporan')}>
          <span className="stat-icon gold">📊</span>
          <div>
            <p>Laporan Jentik</p>
            <strong>{abjTotal}</strong>
            <small>Tahun berjalan · {yearLabel}</small>
          </div>
        </article>}
        {access.laporan_dbd && <article className="stat-card clickable" onClick={() => setView('laporan_dbd')}>
          <span className="stat-icon coral">🦟</span>
          <div>
            <p>Laporan DBD</p>
            <strong>{dbdTotal}</strong>
            <small>Tahun berjalan · {yearLabel}</small>
          </div>
        </article>}
      </div>

      {/* Analisa & informasi */}
      <section className="section-head">
        <div>
          <h2>Analisa & Informasi</h2>
          <p>Indikator kesehatan lingkungan dan penyakit, dihitung otomatis dari seluruh modul</p>
        </div>
      </section>

      <div className="dash-grid">
        {access.uji_air && <article className="insight-card">
          <header>
            <span className="insight-icon">💧</span>
            <h3>Kualitas Air</h3>
            <em className={`badge ${waterBadge.cls}`}>{waterBadge.label}</em>
          </header>
          <strong className="insight-value">{waterPct === null ? '–' : `${waterPct}%`}</strong>
          <p className="insight-hint">Sampel memenuhi standar (pH 6,5–8,5 · kekeruhan ≤ 5 · TDS ≤ 1000 · bebas E. coli)</p>
          <ul className="insight-list">
            <li><span>pH rata-rata</span><b>{avgPh === null ? '-' : avgPh.toFixed(1)}</b></li>
            <li><span>Sampel diperiksa</span><b>{waterChecked} dari {waterTotal}</b></li>
            <li><span>Periode data</span><b>{yearLabel}</b></li>
          </ul>
        </article>}

        {access.uji_udara && <article className="insight-card">
          <header>
            <span className="insight-icon">🌬️</span>
            <h3>Kualitas Udara</h3>
            <em className={`badge ${airBadge.cls}`}>{airBadge.label}</em>
          </header>
          <strong className="insight-value">{avgPm25 === null ? '–' : `${avgPm25.toFixed(1)}`}<small className="insight-unit"> µg/m³ PM2.5</small></strong>
          <p className="insight-hint">Ambang acuan: PM2.5 55 · PM10 80 µg/m³ · kebisingan 55 dB</p>
          <ul className="insight-list">
            <li><span>PM10 rata-rata</span><b>{avgPm10 === null ? '-' : `${avgPm10.toFixed(1)} µg/m³`}</b></li>
            <li><span>Kebisingan rata-rata</span><b>{avgNoise === null ? '-' : `${avgNoise.toFixed(1)} dB`}</b></li>
            <li><span>Melebihi ambang</span><b>{airOver} dari {airSampleCount} sampel</b></li>
            <li><span>Periode data</span><b>{yearLabel}</b></li>
          </ul>
        </article>}

        {access.pangan && <article className="insight-card">
          <header>
            <span className="insight-icon">🍱</span>
            <h3>Keamanan Pangan</h3>
            <em className={`badge ${foodBadge.cls}`}>{foodBadge.label}</em>
          </header>
          <strong className="insight-value">{foodSafePct === null ? '–' : `${foodSafePct}%`}</strong>
          <p className="insight-hint">{foodFindings ? `Temuan: ${foodFindings}` : 'Belum ada temuan bahan berbahaya pada sampel'}</p>
          <ul className="insight-list">
            <li><span>Sampel diperiksa</span><b>{foodSamples}</b></li>
            <li><span>Terindikasi zat berbahaya</span><b>{foodSamplesPositive}</b></li>
            <li><span>Pemeriksaan lulus</span><b>{foodLulus} dari {foodTotal}</b></li>
            <li><span>Periode data</span><b>{yearLabel}</b></li>
          </ul>
        </article>}

        {access.posyandu && <article className="insight-card">
          <header>
            <span className="insight-icon">🩺</span>
            <h3>CKG &amp; POSBINDU</h3>
            <em className={`badge ${ckgBadge.cls}`}>{ckgBadge.label}</em>
          </header>
          <strong className="insight-value">{ckgTotal}<small className="insight-unit"> pemeriksaan</small></strong>
          <p className="insight-hint">Peserta terperiksa {ckgParticipantsAllTime} · posyandu dalam cakupan Anda {ckgPosyanduScoped}</p>
          <ul className="insight-list">
            <li><span>Pasien baru / lama</span><b>{ckgBaru} / {ckgLama}</b></li>
            <li><span>Lansia (≥ 60 tahun)</span><b>{ckgLansia.length} pemeriksaan</b></li>
            <li><span>Sistolik ≥ 140 · Gula ≥ 200</span><b>{ckgSistTinggi} · {ckgGulaTinggi}</b></li>
            <li><span>Lansia dirujuk (skrining)</span><b>{ckgRujuk}</b></li>
            <li><span>Berat badan rata-rata</span><b>{ckgAvgBb === null ? '-' : `${ckgAvgBb.toFixed(1)} kg`}</b></li>
            <li><span>Periode data</span><b>{yearLabel}</b></li>
          </ul>
        </article>}

        {access.ckg_posyandu && <article className="insight-card">
          <header>
            <span className="insight-icon">🧒</span>
            <h3>CKG &amp; POSYANDU (Anak)</h3>
            <em className={`badge ${ckgAnakBadge.cls}`}>{ckgAnakBadge.label}</em>
          </header>
          <strong className="insight-value">{ckgAnakTotal}<small className="insight-unit"> kunjungan</small></strong>
          <p className="insight-hint">Anak terdaftar {raw.ckgAnakChildren} · {ckgAnakPosyanduIds.size} posyandu aktif tahun ini</p>
          <ul className="insight-list">
            <li><span>Sasaran baru / lama</span><b>{ckgAnakBaru} / {ckgAnakLama}</b></li>
            <li><span>Anak diukur</span><b>{ckgAnakDiukur} anak</b></li>
            <li><span>Anak menjalani skrining</span><b>{ckgAnakSkrining} anak</b></li>
            <li><span>Temuan karies / batuk TB</span><b>{ckgAnakTemuan} kunjungan</b></li>
            <li><span>Periode data</span><b>{yearLabel}</b></li>
          </ul>
        </article>}

        {access.laporan && <article className="insight-card">
          <header>
            <span className="insight-icon">🦟</span>
            <h3>Angka Bebas Jentik</h3>
            <em className={`badge ${abjBadge.cls}`}>{abjBadge.label}</em>
          </header>
          <strong className="insight-value">{abjPct === null ? '–' : `${abjPct.toFixed(1)}%`}</strong>
          <p className="insight-hint">Target minimal 80% rumah negatif jentik</p>
          <ul className="insight-list">
            <li><span>Rumah diperiksa</span><b>{abjDiperiksa}</b></li>
            <li><span>Positif jentik</span><b>{abjPositif}</b></li>
            <li><span>Negatif jentik</span><b>{abjNegatif}</b></li>
            <li><span>Periode data</span><b>{yearLabel}</b></li>
          </ul>
        </article>}

        {access.laporan_dbd && <article className="insight-card">
          <header>
            <span className="insight-icon">🩺</span>
            <h3>Kasus DBD</h3>
            <em className={`badge ${dbdBadge.cls}`}>{dbdBadge.label}</em>
          </header>
          <strong className="insight-value">{dbdTotal}<small className="insight-unit"> kasus</small></strong>
          <p className="insight-hint">CFR {dbdCfr === null ? '-' : `${dbdCfr.toFixed(1)}%`} · rasio kematian terhadap total kasus</p>
          <ul className="insight-list">
            <li><span>Sembuh</span><b>{dbdSembuh}</b></li>
            <li><span>Meninggal</span><b>{dbdMeninggal}</b></li>
            <li><span>Periode data</span><b>{yearLabel}</b></li>
          </ul>
        </article>}

        {access.entry && <article className="insight-card">
          <header>
            <span className="insight-icon">🏠</span>
            <h3>Cakupan Pendataan</h3>
            <em className={`badge ${entryTotal > 0 ? 'ok' : 'neutral'}`}>{entryTotal > 0 ? 'AKTIF TAHUN INI' : 'BELUM ADA UPDATE'}</em>
          </header>
          <strong className="insight-value">{entryTotal}<small className="insight-unit"> rumah</small></strong>
          <p className="insight-hint">{data.jamban} jamban terdata — indikator penting pencegahan jentik & DBD</p>
          <ul className="insight-list">
            <li><span>Kartu keluarga</span><b>{data.kk} KK</b></li>
            <li><span>Jiwa terdata</span><b>{data.jiwa} ({data.jiwaMenetap} menetap)</b></li>
            <li><span>Periode data</span><b>{yearLabel}</b></li>
          </ul>
        </article>}
      </div>

      {/* Tren */}
      <section className="section-head">
        <div>
          <h2>Tren Tahun Berjalan</h2>
          <p>Pergerakan aktivitas pemeriksaan dan pelaporan per bulan · {periodLabel}</p>
        </div>
      </section>

      <div className="dash-grid two">
        <article className="chart-card">
          <header>
            <h3>Aktivitas Pemeriksaan</h3>
            <span className="chart-total">{activityByMonth.reduce((sum, item) => sum + item, 0)} kegiatan</span>
          </header>
          <p className="chart-hint">Gabungan entry rumah, uji air, uji udara, pemeriksaan pangan{access.posyandu ? ', CKG/POSBINDU' : ''}{access.ckg_posyandu ? ', dan CKG &amp; POSYANDU' : ''}</p>
          <div className="bar-chart">
            {months.map((month, index) => (
              <div className="bar-col" key={`activity-${month.label}-${index}`} title={`${month.label}: ${activityByMonth[index]} kegiatan`}>
                <span className="bar-num">{activityByMonth[index]}</span>
                <div className="bar-track"><div className="bar" style={{ height: `${Math.round((activityByMonth[index] / maxActivity) * 100)}%` }} /></div>
                <span className="bar-label">{month.label}</span>
              </div>
            ))}
          </div>
        </article>

        {access.laporan && <article className="chart-card">
          <header>
            <h3>Jentik & DBD</h3>
            <span className="chart-legend"><i className="legend-dot jentik" />Positif jentik <i className="legend-dot dbd" />Kasus DBD</span>
          </header>
          <p className="chart-hint">Perbandingan temuan positif jentik dan kasus DBD tiap bulan</p>
          <div className="bar-chart">
            {months.map((month, index) => (
              <div className="bar-col" key={`cases-${month.label}-${index}`} title={`${month.label}: ${jentikByMonth[index]} positif jentik, ${dbdByMonth[index]} kasus DBD`}>
                <span className="bar-num">{jentikByMonth[index] + dbdByMonth[index]}</span>
                <div className="bar-track">
                  <div className="bar jentik" style={{ height: `${Math.round((jentikByMonth[index] / maxCases) * 100)}%` }} />
                  <div className="bar dbd" style={{ height: `${Math.round((dbdByMonth[index] / maxCases) * 100)}%` }} />
                </div>
                <span className="bar-label">{month.label}</span>
              </div>
            ))}
          </div>
        </article>}
      </div>

      {/* Sebaran wilayah */}
      <section className="section-head">
        <div>
          <h2>Sebaran per Kelurahan</h2>
          <p>{distSubtitle}</p>
        </div>
        {access.wilayah && <button className="text-button" onClick={() => setView('wilayah')} type="button">Kelola wilayah</button>}
      </section>

      <div className="dist-card">
        {topKel.length === 0 ? (
          <p className="dist-empty">Belum ada data dengan informasi kelurahan.</p>
        ) : topKel.map((item) => (
          <div className="dist-row" key={item.name}>
            <span className="dist-name">{item.name}</span>
            <div className="dist-bar"><i style={{ width: `${Math.round((item.count / maxKel) * 100)}%` }} /></div>
            <b className="dist-value">{item.count}</b>
          </div>
        ))}
      </div>
    </>}
  </>
}

// === Import Entry Data via Excel (mengikuti rule form manual) ===
const IMPORT_BASE_HEADERS = ['Tanggal (YYYY-MM-DD)', 'Kelurahan', 'RW', 'RT', 'Kelompok Entry', 'No KK (16 digit)', 'NIK Kepala Keluarga', 'Nama Kepala Keluarga', 'Alamat', 'Total Jiwa', 'Jiwa Menetap', 'Jumlah Jamban'] as const

type ImportAnswer = { pillar: string; code: string; answer: boolean }
type ImportCard = { rowNum: number; kkNumber: string; nik: string; name: string; address: string; totalJiwa: number; jiwaMenetap: number; jambanCount: number; answers: ImportAnswer[] }
type ImportGroup = { key: string; entryDate: string; kelurahanId: string; rwId: string; rtId: string; cards: ImportCard[]; warnings: string[] }

// Pertanyaan pilihan tunggal (radio) per kelompok — di luar daftar ini boleh
// dipilih lebih dari satu (checkbox):
//   • pilar 'jamban' — 4 opsi jenis pembuangan tinja (satu jenis per KK);
//   • 'sumber_air' bagian JENIS sumber air (8 opsi "Layak : ..." / "Tidak Layak : ...").
// Praktik pengolahan/penyimpanan (Air diolah/Dimasak, Air baku keruh
// diendapkan/disaring, Air disimpan tertutup, Makanan tertutup, Pisah dari B3,
// Terapkan 5 kunci Pangan) dan seluruh Fasilitas Jamban (Buang Air Besar di
// Jamban, Jamban Milik Sendiri, Kloset Leher Angsa) multi pilihan (checkbox)
// sesuai permintaan pengguna. Data lama tidak diubah — hanya mengikuti pilihan
// baru saat entry disimpan ulang.
const SINGLE_CHOICE_CODES: Record<string, string[]> = {
  jamban: questionnaireData.jamban.map((q) => q.code),
  sumber_air: [
    'perpipaan', 'kran_umum', 'sumur_gali_terlindung', 'sumur_gali_pompa',
    'sumur_bor_pompa', 'mata_air_terlindung', 'air_hujan', 'sungai_tidak_terlindung',
  ],
}

function isSingleChoiceQuestion(pillar: string, code: string): boolean {
  return SINGLE_CHOICE_CODES[pillar]?.includes(code) ?? false
}

function importQuestionPillar(): Record<string, string> {
  const map: Record<string, string> = {}
  Object.entries(questionnaireData).forEach(([pillar, questions]) => {
    questions.forEach((q) => { map[q.code] = pillar })
  })
  return map
}

function parseImportBool(raw: unknown): boolean | null | 'invalid' {
  if (raw === null || raw === undefined) return null
  const text = String(raw).trim().toLowerCase()
  if (text === '') return null
  if (['ya', 'y', 'yes', '1', 'true', 'benar'].includes(text)) return true
  if (['tidak', 't', 'no', '0', 'false', 'salah'].includes(text)) return false
  return 'invalid'
}

function parseImportDate(raw: unknown): string | null {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear()
    const m = String(raw.getMonth() + 1).padStart(2, '0')
    const d = String(raw.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  const text = String(raw ?? '').trim()
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (dt.getFullYear() !== Number(match[1]) || dt.getMonth() !== Number(match[2]) - 1 || dt.getDate() !== Number(match[3])) return null
  return text
}

function parseImportInt(raw: unknown): number | null {
  const text = String(raw ?? '').trim()
  if (text === '') return 0
  if (!/^\d+$/.test(text)) return null
  const value = Number(text)
  return Number.isSafeInteger(value) ? value : null
}

// Nomor RW/RT di Excel rawan kehilangan nol depan: sel General berisi "01"
// disimpan Excel sebagai angka 1 dan terbaca sebagai "1", sementara database
// menyimpan "01". Samakan dengan perbandingan eksak dulu, lalu fallback
// tanpa-nol-depan agar "1" tetap cocok dengan "01".
function normalizeRegionNumber(raw: string): string {
  const stripped = cleanImportText(raw).replace(/^0+/, '')
  return stripped === '' ? '0' : stripped
}

// Data copy-paste ke Excel sering membawa karakter tak terlihat (zero-width
// space U+200B-U+200D, BOM U+FEFF, NBSP) yang membuat pencocokan nama gagal
// walau terlihat sama. Bersihkan dulu sebelum dibandingkan.
function cleanImportText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .trim()
}

function downloadEntryImportTemplate() {
  const codeToPillar = importQuestionPillar()
  const codes = Object.keys(codeToPillar)
  const dataHeader = [...IMPORT_BASE_HEADERS, ...codes]
  const dataWs = XLSX.utils.aoa_to_sheet([dataHeader])
  dataWs['!cols'] = [...IMPORT_BASE_HEADERS.map(() => ({ wch: 22 })), ...codes.map(() => ({ wch: 24 }))]
  const exampleA = ['2026-09-25', 'Padasuka', '5', '1', '1', '3273010101010001', '3273010101010001', 'Contoh Kepala Keluarga 1', 'Jl. Contoh No. 1', 4, 4, 1]
  const exampleB = ['2026-09-25', 'Padasuka', '5', '1', '1', '3273010101010002', '3273010101010002', 'Contoh Kepala Keluarga 2', 'Jl. Contoh No. 2', 3, 3, 1]
  const exampleWs = XLSX.utils.aoa_to_sheet([dataHeader, exampleA, exampleB])
  exampleWs['!cols'] = dataWs['!cols']
  const panduanHeader = ['Kode Kolom', 'Pilar', 'Pertanyaan', 'Cara Isi']
  const panduanRows: (string | number)[][] = [
    ['Tanggal (YYYY-MM-DD)', '-', '-', 'Wajib. Format YYYY-MM-DD, mis. 2026-09-25'],
    ['Kelurahan', '-', '-', 'Wajib. Nama persis seperti di menu Wilayah'],
    ['RW / RT', '-', '-', 'Wajib. Nomor seperti di menu Wilayah; "01" atau "1" sama-sama diterima (format sel: Teks)'],
    ['Kelompok Entry', '-', '-', 'Opsional. Samakan angkanya bila beberapa KK adalah 1 kunjungan/entry. Kosongkan bila tiap baris adalah entry sendiri'],
    ['No KK (16 digit)', '-', '-', 'Wajib. Angka, maksimal 16 digit'],
    ['NIK Kepala Keluarga', '-', '-', 'Opsional. Angka, maksimal 16 digit'],
    ['Nama Kepala Keluarga', '-', '-', 'Wajib'],
    ['Alamat', '-', '-', 'Opsional'],
    ['Total Jiwa / Jiwa Menetap / Jumlah Jamban', '-', '-', 'Angka ≥ 0 (kosong = 0). Jiwa Menetap ≤ Total Jiwa'],
  ]
  Object.entries(questionnaireData).forEach(([pillar, questions]) => {
    questions.forEach((q) => {
      // Kelompok pilihan tunggal (radio di form) hanya boleh punya 1 jawaban Ya.
      const cara = isSingleChoiceQuestion(pillar, q.code)
        ? (pillar === 'sumber_air'
            ? 'Ya / Tidak — pilihan tunggal: hanya boleh 1 Ya pada jenis sumber air (kosongkan bila tidak ditanya)'
            : 'Ya / Tidak — pilihan tunggal: hanya boleh 1 Ya di seluruh pilar ini (kosongkan bila tidak ditanya)')
        : 'Ya / Tidak (kosongkan bila tidak ditanya)'
      panduanRows.push([q.code, pillar, q.text, cara])
    })
  })
  const panduanWs = XLSX.utils.aoa_to_sheet([panduanHeader, ...panduanRows])
  panduanWs['!cols'] = [{ wch: 32 }, { wch: 18 }, { wch: 60 }, { wch: 48 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, dataWs, 'Data')
  XLSX.utils.book_append_sheet(wb, exampleWs, 'Contoh')
  XLSX.utils.book_append_sheet(wb, panduanWs, 'Panduan')
  XLSX.writeFile(wb, 'template_import_entry.xlsx')
}

// Ambil semua baris tanpa terpotong limit default 1000/query.
// Daftar id dipecah per chunk (URL .in() terlalu panjang bisa gagal); tiap
// chunk dihitung totalnya lalu seluruh halaman diambil PARALEL sehingga
// 25rb+ baris tidak membutuhkan puluhan request berurutan.
async function fetchInBatches<T>(table: string, column: string, ids: string[], batchSize = 400): Promise<T[]> {
  if (!supabase || ids.length === 0) return []
  const client = supabase
  const pageSize = 1000
  const chunks: string[][] = []
  for (let i = 0; i < ids.length; i += batchSize) chunks.push(ids.slice(i, i + batchSize))

  // Tanpa query count terpisah: cukup loop halaman sampai hasilnya tidak penuh.
  // Order 'id' menjaga paginasi stabil. Batch lebih besar (400) memangkas jumlah
  // request secara drastis dibanding 100 per batch.
  const perChunk = await Promise.all(chunks.map(async (chunk): Promise<T[]> => {
    const rows: T[] = []
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await client
        .from(table).select('*').in(column, chunk)
        .order('id')
        .range(from, from + pageSize - 1)
      if (error) throw error
      const page = (data ?? []) as T[]
      rows.push(...page)
      if (page.length < pageSize) break
    }
    return rows
  }))
  return perChunk.flat()
}

// Ambil seluruh baris satu tabel dengan paginasi .range() sehingga tidak
// terpotong batas default 1.000 baris per query Supabase. Tiebreaker 'id'
// dipakai agar urutan stabil dan tidak ada baris terlewat/terduplikasi
// antar halaman. `apply` dipakai untuk filter (mis. kader -> miliknya saja).
async function fetchAllRows<T>(
  table: string,
  select = '*',
  apply?: (q: any) => any,
  order?: { column: string; ascending?: boolean },
): Promise<T[]> {
  if (!supabase) return []
  const client = supabase
  const pageSize = 1000
  const rows: T[] = []
  for (let from = 0; ; from += pageSize) {
    let query = client.from(table).select(select)
    if (apply) query = apply(query)
    if (order?.column) query = query.order(order.column, { ascending: order.ascending ?? false })
    query = query.order('id')
    const { data, error } = await query.range(from, from + pageSize - 1)
    if (error) throw error
    const chunk = (data ?? []) as T[]
    rows.push(...chunk)
    if (chunk.length < pageSize) break
  }
  return rows
}

// Hapus entry beserta kartu keluarga & jawaban kuesionernya. Anak-baris dihapus
// lebih dulu agar aman walau FK di database tidak memakai ON DELETE CASCADE.
// Id diproses per batch agar URL .in() tidak terlalu panjang.
async function deleteEntriesById(ids: string[]): Promise<string[]> {
  if (!supabase || ids.length === 0) return []
  const failures: string[] = []
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50)
    try {
      const { data: cards, error: cardsErr } = await supabase
        .from('family_cards').select('id').in('entry_id', batch)
      if (cardsErr) throw cardsErr
      const cardIds = (cards ?? []).map((card: any) => card.id)
      for (let j = 0; j < cardIds.length; j += 100) {
        const cardBatch = cardIds.slice(j, j + 100)
        const { error: qrErr } = await supabase
          .from('questionnaire_responses').delete().in('family_card_id', cardBatch)
        if (qrErr) throw qrErr
      }
      const { error: fcErr } = await supabase.from('family_cards').delete().in('entry_id', batch)
      if (fcErr) throw fcErr
      const { error: entryErr } = await supabase.from('entries').delete().in('id', batch)
      if (entryErr) throw entryErr
    } catch (err) {
      failures.push(err instanceof Error ? err.message : String(err))
    }
  }
  return failures
}

function EntryPage({ profile, kelurahan, rw, rt }: { profile: UserProfile | null; kelurahan: Region[]; rw: Region[]; rt: Region[] }) {
  // Kader: label modul menyertakan nama posyandu dari username akun
  // (mis. Melati1P@sigesit.local -> "Data Entry - Posyandu Melati1P").
  const entryEyebrow = profile?.role === 'kader' && profile.username?.trim()
    ? `Data Entry - Posyandu ${profile.username.trim()}`
    : 'Entry Data'
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [nextEntryNumber, setNextEntryNumber] = useState(1)
  const [searchKeyword, setSearchKeyword] = useState('')
  // Filter rentang tanggal: default KOSONG (tanpa batas). Alasan: banyak entry
  // ber-tanggal masa depan (mis. impor bulk tanggal 31/bulan atau 2027-01-02);
  // jika default berakhir "hari ini", data itu tersembunyi diam-diam padahal
  // pencarian bebas (yang mengabaikan tanggal) tetap menemukannya — menimbulkan
  // kesan filter Wilayah/RW rusak. Rentang tetap berlaku bila user mengisinya.
  const [filterStart, setFilterStart] = useState('')
  const [filterEnd, setFilterEnd] = useState('')
  // Filter wilayah cascading di tabel hasil: kelurahan -> RW -> RT
  // (RW muncul mengikuti kelurahan terpilih; RT mengikuti RW + kelurahan).
  const [filterKelurahanId, setFilterKelurahanId] = useState('')
  const [filterRwId, setFilterRwId] = useState('')
  const [filterRtId, setFilterRtId] = useState('')
  // Riwayat update per baris: sumber indikator warna & panel detail perubahan.
  const [entryUpdateLogs, setEntryUpdateLogs] = useState<Record<string, EntryUpdateLog[]>>({})
  const [updateLogEntry, setUpdateLogEntry] = useState<Entry | null>(null)
  // View-only detail data (tanpa edit).
  const [viewEntry, setViewEntry] = useState<Entry | null>(null)
  // Pagination tabel hasil: 1.000 baris per halaman.
  const [tablePage, setTablePage] = useState(1)
  // Hapus massal (multi-select baris) — hanya untuk level super_admin.
  const canBulkDelete = profile?.role === 'super_admin'
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([])
  const [bulkDeleting, setBulkDeleting] = useState(false)
  // Pengaman hapus massal: panel konfirmasi dengan ketik teks "HAPUS".
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const [bulkConfirmText, setBulkConfirmText] = useState('')
  // Notifikasi di halaman daftar (mis. aturan pemilihan untuk Duplicate).
  // Dipisah dari `error` karena `error` menutupi seluruh halaman daftar.
  const [notice, setNotice] = useState<{ kind: 'info' | 'warn'; text: string } | null>(null)
  // Mode Duplicate: form dibuka berisi salinan data sumber tetapi disimpan
  // sebagai record BARU (editing tetap null → cabang INSERT di submit).
  const [duplicating, setDuplicating] = useState(false)
  const [duplicateSourceNumber, setDuplicateSourceNumber] = useState<number | null>(null)
  const [focusEntryDate, setFocusEntryDate] = useState(false)
  const entryDateRef = useRef<HTMLInputElement>(null)

  // Filter regions based on user profile.
  // Kader terkunci pada wilayahnya; super_admin/admin bebas memilih wilayah apapun.
  const scopeByProfile = profile?.role === 'kader'
  const userKelurahan = scopeByProfile && profile?.kelurahanId ? kelurahan.filter(k => k.id === profile.kelurahanId) : kelurahan
  const userRw = !scopeByProfile ? rw :
                profile?.rwId ? rw.filter(r => r.id === profile.rwId) :
                profile?.kelurahanId ? rw.filter(r => r.kelurahanId === profile.kelurahanId) : rw
  // Kader: kelurahan & RW tetap tunggal, tetapi RT boleh lebih dari satu
  // (banyak RT dalam 1 RW & 1 kelurahan yang sama).
  const kaderRtIds = scopeByProfile
    ? new Set<string>(profile?.rtIds?.length ? profile.rtIds : profile?.rtId ? [profile.rtId] : [])
    : null
  const userRt = !scopeByProfile ? rt :
                kaderRtIds && kaderRtIds.size > 0 ? rt.filter(r => kaderRtIds.has(r.id)) :
                profile?.rwId ? rt.filter(r => r.rwId === profile.rwId) :
                profile?.kelurahanId ? rt.filter(r => {
                  const rwItem = rw.find(rw => rw.id === r.rwId)
                  return rwItem?.kelurahanId === profile.kelurahanId
                }) : rt
  // RT default untuk form kader: RT pertama yang dipilikinya.
  const kaderDefaultRtId = profile?.rtIds?.[0] || profile?.rtId || ''

  // Opsi filter cascading: daftar RW mengikuti kelurahan terpilih,
  // daftar RT mengikuti RW terpilih (dan kelurahan induknya).
  const filterRwOptions = filterKelurahanId
    ? userRw.filter((item) => item.kelurahanId === filterKelurahanId)
    : userRw
  const filterRtOptions = (() => {
    let list = userRt
    if (filterKelurahanId) {
      const rwIdSet = new Set(filterRwOptions.map((item) => item.id))
      list = list.filter((item) => item.rwId && rwIdSet.has(item.rwId))
    }
    if (filterRwId) list = list.filter((item) => item.rwId === filterRwId)
    return list
  })()

  const [selectedKelurahanId, setSelectedKelurahanId] = useState(scopeByProfile ? profile?.kelurahanId || '' : '')
  const [selectedRwId, setSelectedRwId] = useState(scopeByProfile ? profile?.rwId || '' : '')
  const [selectedRtId, setSelectedRtId] = useState(scopeByProfile ? kaderDefaultRtId : '')

  // Profil tiba belakangan (async); selaraskan auto-filter wilayah kader
  // tanpa menimpa pilihan yang sudah diubah user. Admin tidak diisi otomatis
  // agar bebas memilih wilayah apapun.
  useEffect(() => {
    if (profile?.role !== 'kader') return
    if (profile?.kelurahanId) {
      setSelectedKelurahanId((prev) => prev || profile.kelurahanId || '')
      setFilterKelurahanId((prev) => prev || profile.kelurahanId || '')
    }
    if (profile?.rwId) {
      setSelectedRwId((prev) => prev || profile.rwId || '')
      setFilterRwId((prev) => prev || profile.rwId || '')
    }
    const defaultRt = profile?.rtIds?.[0] || profile?.rtId || ''
    if (defaultRt) setSelectedRtId((prev) => prev || defaultRt)
  }, [profile?.role, profile?.kelurahanId, profile?.rwId, profile?.rtIds?.join(','), profile?.rtId])

  // Nama penginput: dipetakan dari profiles via officer_id.
  // Bila RLS membatasi, fallback ke nama profil sendiri / '-'.
  const [officerNames, setOfficerNames] = useState<Record<string, string>>({})

  function officerName(officerId: string) {
    if (officerNames[officerId]) return officerNames[officerId]
    if (profile && officerId === profile.id && profile.fullName) return profile.fullName
    return '-'
  }

  // Baris entry yang diperluas untuk melihat semua sub-KK di dalamnya
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null)
  const [familyCards, setFamilyCards] = useState<FamilyCard[]>([])
  const [questionnaireResponses, setQuestionnaireResponses] = useState<QuestionnaireResponse[]>([])
  const [currentKkIndex, setCurrentKkIndex] = useState(0)

  // Data lama boleh berisi beberapa jawaban Ya pada kelompok pilihan tunggal;
  // saat dimuat (edit/duplicate) hanya yang paling awal menurut urutan daftar
  // pertanyaan yang dipertahankan, sisanya ditandai Tidak. Pertanyaan multi
  // pilihan (mis. praktik sumber air, fasilitas jamban) tidak disentuh.
  function normalizeSingleChoiceResponses(responses: QuestionnaireResponse[]) {
    const winner = new Map<string, { order: number; ref: QuestionnaireResponse }>()
    for (const response of responses) {
      if (!isSingleChoiceQuestion(response.pillar, response.questionCode) || !response.answer) continue
      const key = `${response.familyCardId}:${response.pillar}`
      const order = questionnaireData[response.pillar]?.findIndex(q => q.code === response.questionCode) ?? Number.MAX_SAFE_INTEGER
      const current = winner.get(key)
      if (!current || order < current.order) winner.set(key, { order, ref: response })
    }
    return responses.map(response => {
      if (!isSingleChoiceQuestion(response.pillar, response.questionCode) || !response.answer) return response
      const key = `${response.familyCardId}:${response.pillar}`
      if (winner.get(key)?.ref === response) return response
      return { ...response, answer: false }
    })
  }

  async function loadEntries() {
    if (!supabase || !profile) {
      console.log('loadEntries: supabase or profile missing', { supabase: !!supabase, profile: !!profile })
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      // Ambil SEMUA baris: Supabase membatasi 1.000 baris per query. Halaman
      // pertama sekaligus menghitung total; sisanya diambil paralel agar tidak
      // menunggu satu per satu.
      const pageSize = 1000
      const client = supabase
      const buildPage = (from: number, to: number, withCount: boolean) => {
        let query = client.from('entries').select('*', withCount ? { count: 'exact' } : undefined)
        if (profile.role === 'kader') {
          // Kader melihat data berdasarkan wilayah/RW/RT yang dipetakan (termasuk
          // data yang diinput admin/super_admin pada wilayah terkait).
          if (profile.kelurahanId) query = query.eq('kelurahan_id', profile.kelurahanId)
          if (profile.rwId) query = query.eq('rw_id', profile.rwId)
          const kaderRtIds = profile.rtIds?.length ? profile.rtIds : profile.rtId ? [profile.rtId] : []
          if (kaderRtIds.length === 1) query = query.eq('rt_id', kaderRtIds[0])
          else if (kaderRtIds.length > 1) query = query.in('rt_id', kaderRtIds)
        }
        return query
          .order('entry_date', { ascending: false })
          .order('entry_number', { ascending: false })
          .order('id')
          .range(from, to)
      }
      const data: any[] = []
      let loadError: { message: string } | null = null
      const firstPage = await buildPage(0, pageSize - 1, true)
      if (firstPage.error) {
        loadError = firstPage.error
      } else {
        data.push(...(firstPage.data ?? []))
        const total = firstPage.count ?? data.length
        const pageCount = Math.ceil(total / pageSize)
        if (pageCount > 1) {
          const rest = await Promise.all(
            Array.from({ length: pageCount - 1 }, (_, index) => {
              const from = (index + 1) * pageSize
              return buildPage(from, from + pageSize - 1, false)
            }),
          )
          for (const res of rest) {
            if (res.error) { loadError = res.error; break }
            data.push(...(res.data ?? []))
          }
        }
      }
      const error = loadError
      console.log('loadEntries result:', { rows: data.length, error: error?.message })
      if (error) {
        console.error('Error loading entries:', error)
        setError(`Gagal memuat data: ${error.message}`)
        setLoading(false)
        return
      }
      if (!data || data.length === 0) {
        setEntries([])
        setEntryUpdateLogs({})
        setLoading(false)
        return
      }
      const entryIds = data.map((e: any) => e.id)
      // Kartu keluarga, nama penginput, dan riwayat update tidak saling
      // bergantung — ambil bersamaan agar total waktu mengikuti request
      // terlama, bukan penjumlahan semuanya.
      const officerIds = [...new Set(data.map((e: any) => e.officer_id).filter(Boolean))] as string[]
      // Jawaban kuesioner sengaja TIDAK dimuat di daftar (dipakai hanya saat
      // form edit dibuka, sudah di-lazy-load di openForm).
      const [fcArray, officerNamesMap, groupedLogs] = await Promise.all([
        fetchInBatches<any>('family_cards', 'entry_id', entryIds).catch((fcError) => {
          console.error('Error loading family cards:', fcError)
          return [] as any[]
        }),
        (async (): Promise<Record<string, string>> => {
          if (officerIds.length === 0) return {}
          try {
            const { data: profData, error: profError } = await client
              .from('profiles').select('id, full_name').in('id', officerIds)
            if (profError || !profData) return {}
            const map: Record<string, string> = {}
            profData.forEach((p: any) => { if (p?.id && p?.full_name) map[p.id] = String(p.full_name) })
            return map
          } catch (mapErr) {
            console.warn('Gagal memuat nama penginput:', mapErr)
            return {}
          }
        })(),
        (async (): Promise<Record<string, EntryUpdateLog[]>> => {
          try {
            const rawLogs = await fetchAllRows<any>('entry_update_logs', '*', undefined, { column: 'created_at', ascending: false })
            const loadedIds = new Set(entryIds)
            const grouped: Record<string, EntryUpdateLog[]> = {}
            for (const row of rawLogs) {
              if (!loadedIds.has(row.entry_id)) continue
              const log: EntryUpdateLog = {
                id: row.id,
                entryId: row.entry_id,
                sourceTable: String(row.source_table || 'entries'),
                changed: (row.changed || {}) as EntryUpdateLog['changed'],
                context: row.context ?? null,
                changedBy: row.changed_by ?? null,
                changedByName: row.changed_by_name ?? null,
                createdAt: row.created_at,
              }
              if (!grouped[log.entryId]) grouped[log.entryId] = []
              grouped[log.entryId].push(log)
            }
            return grouped
          } catch (logErr) {
            console.warn('Gagal memuat riwayat update entry:', logErr)
            return {}
          }
        })(),
      ])
      // Group family cards by entry_id
      const fcByEntryId = new Map<string, typeof fcArray>()
      fcArray.forEach((fc: any) => {
        const arr = fcByEntryId.get(fc.entry_id) || []
        arr.push(fc)
        fcByEntryId.set(fc.entry_id, arr)
      })
      // Map entries with proper camelCase conversion and grouped relations.
      const entriesWithDetails: Entry[] = data.map((entry: any) => {
        const fcs = fcByEntryId.get(entry.id) || []
        return {
          id: entry.id,
          entryNumber: entry.entry_number,
          entryDate: entry.entry_date,
          officerId: entry.officer_id,
          kelurahanId: entry.kelurahan_id,
          rwId: entry.rw_id,
          rtId: entry.rt_id,
          familyCards: fcs.map((fc: any) => ({
            id: fc.id,
            entryId: fc.entry_id,
            kkSequence: fc.kk_sequence,
            kkNumber: fc.kk_number,
            nikKepalaKeluarga: fc.nik_kepala_keluarga || '',
            kepalaKeluarga: fc.kepala_keluarga || '',
            address: fc.address,
            totalJiwa: fc.total_jiwa,
            jiwaMenetap: fc.jiwa_menetap,
            jambanCount: fc.jamban_count
          })),
          questionnaireResponses: []
        }
      })
      setEntries(entriesWithDetails)
      setOfficerNames(officerNamesMap)
      setEntryUpdateLogs(groupedLogs)
      void getNextEntryNumber(entriesWithDetails)
    } catch (err) {
      console.error('Unexpected error in loadEntries:', err)
      setError(`Terjadi kesalahan: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  // ==== Penampil riwayat update (indikator & detail perubahan per baris) ====
  const logsForEntry = (id: string) => entryUpdateLogs[id] ?? []

  function formatLogValue(field: string, value: unknown): string {
    if (value === null || value === undefined || value === '') return '(kosong)'
    if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak'
    const str = String(value)
    if (field === 'kelurahan_id') return kelurahan.find(k => k.id === str)?.name || str
    if (field === 'rw_id') {
      const found = rw.find(r => r.id === str)
      return found ? `RW ${found.name}` : str
    }
    if (field === 'rt_id') {
      const found = rt.find(r => r.id === str)
      return found ? `RT ${found.name}` : str
    }
    if (field === 'officer_id' || field === 'created_by') {
      const name = officerName(str)
      return name && name !== '-' ? name : str.slice(0, 8)
    }
    return str
  }

  function logActorName(log: EntryUpdateLog): string {
    if (!log.changedBy) return 'Sistem'
    if (log.changedBy === profile?.id) return profile?.fullName || 'Anda'
    return log.changedByName || officerNames[log.changedBy] || 'Petugas lain'
  }

  function logTimeText(iso: string): string {
    return new Date(iso).toLocaleString('id-ID', {
      day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    })
  }

  // Judul ringkas per log: bagian data apa yang disentuh perubahan ini.
  function logSourceLabel(log: EntryUpdateLog): string {
    const ctx = log.context || {}
    if (log.sourceTable === 'family_cards') {
      return `Kartu Keluarga ${String(ctx.kk_number ?? '-')} (${String(ctx.kepala_keluarga || '-')})`
    }
    if (log.sourceTable === 'questionnaire_responses') {
      const pillar = String(ctx.pillar || '')
      const code = String(ctx.question_code || '')
      const question = questionnaireData[pillar]?.find(q => q.code === code)
      const soal = question ? question.text : `${pillar.replace(/_/g, ' ')} / ${code}`
      return ctx.kk_number ? `Kuesioner "${soal}" — KK ${String(ctx.kk_number)}` : `Kuesioner "${soal}"`
    }
    return 'Data Entry'
  }

  async function getNextEntryNumber(loadedEntries?: Entry[]) {
    if (!supabase || !profile) {
      console.log('getNextEntryNumber: supabase or profile missing', { supabase: !!supabase, profile: !!profile })
      return
    }
    // Gunakan entries yang baru dimuat jika ada, jika tidak gunakan state entries
    const currentEntries = loadedEntries || entries
    try {
      // Always calculate local max first to ensure we have a correct fallback
      const entryNumbers = currentEntries.map(entry => entry.entryNumber).filter(Number.isFinite)
      const localMaxEntryNumber = entryNumbers.length > 0 ? Math.max(...entryNumbers) : 0
      console.log('Local max entry number:', localMaxEntryNumber, 'Total entries:', currentEntries.length)
      
      const { data, error } = await supabase.rpc('get_next_entry_number', { officer_id: profile.id })
      console.log('getNextEntryNumber result:', { data, error: error?.message })
      
      if (error) {
        console.error('Error getting next entry number from RPC, using local calculation')
        setNextEntryNumber(localMaxEntryNumber + 1)
        return
      }
      
      // Use the maximum between RPC value and local max + 1 to ensure we never go backwards
      const rpcValue = Number(data)
      const nextNumber = Number.isFinite(rpcValue) && rpcValue > 0
        ? Math.max(Math.trunc(rpcValue), localMaxEntryNumber + 1)
        : localMaxEntryNumber + 1
      setNextEntryNumber(nextNumber)
      console.log('Setting next entry number to:', nextNumber)
    } catch (err) {
      console.error('Unexpected error in getNextEntryNumber:', err)
      // Fallback to local calculation
      const maxEntryNumber = currentEntries.length > 0 ? Math.max(...currentEntries.map(e => e.entryNumber)) : 0
      setNextEntryNumber(maxEntryNumber + 1)
    }
  }

  useEffect(() => {
    void loadEntries()
  }, [profile])

  // Filter entries by wilayah + rentang tanggal + search keyword
  const filteredEntries = entries.filter(entry => {
    if (filterKelurahanId && entry.kelurahanId !== filterKelurahanId) return false
    if (filterRwId && entry.rwId !== filterRwId) return false
    if (filterRtId && entry.rtId !== filterRtId) return false
    // Pencarian bebas: saat kata kunci diisi, rentang tanggal DIABAIKAN agar
    // user tidak perlu mengubah Tanggal Awal/Akhir dulu hanya untuk menemukan data.
    const hasKeyword = searchKeyword.trim().length > 0
    if (!hasKeyword && !inISODateRange(entry.entryDate, filterStart, filterEnd)) return false
    if (!hasKeyword) return true
    const kw = searchKeyword.toLowerCase()
    const kelName = kelurahan.find(k => k.id === entry.kelurahanId)?.name || ''
    const rwName = entry.rwId ? rw.find(r => r.id === entry.rwId)?.name || '' : ''
    const rtName = entry.rtId ? rt.find(r => r.id === entry.rtId)?.name || '' : ''
    const firstKk = entry.familyCards[0]

    // "RW 1" / "RT 2" harus cocok angka persis, bukan substring (agar RW 13/18 tidak ikut).
    const rwRtKw = kw.trim().match(/^(rw|rt)\s*(\d+)$/)
    if (rwRtKw) {
      const wanted = Number.parseInt(rwRtKw[2], 10)
      const actual = extractRegionNumber(rwRtKw[1] === 'rw' ? rwName : rtName)
      return actual !== null && actual === wanted
    }

    return entry.entryDate.includes(searchKeyword)
      || entry.entryNumber.toString().includes(kw)
      || officerName(entry.officerId).toLowerCase().includes(kw)
      || kelName.toLowerCase().includes(kw)
      || rwName.toLowerCase().includes(kw)
      || rtName.toLowerCase().includes(kw)
      || firstKk?.kepalaKeluarga.toLowerCase().includes(kw)
      || firstKk?.kkNumber.toLowerCase().includes(kw)
      || firstKk?.nikKepalaKeluarga.toLowerCase().includes(kw)
  })

  // Pagination tabel hasil: 1.000 baris per halaman. Filter/apapun yang
  // berubah otomatis kembali ke halaman 1 supaya data hasil pencarian
  // langsung tampil.
  const ENTRY_PAGE_SIZE = 1000
  useEffect(() => {
    setTablePage(1)
    setSelectedEntryIds([])
    setBulkConfirmOpen(false)
    setBulkConfirmText('')
    setNotice(null)
  }, [searchKeyword, filterStart, filterEnd, filterKelurahanId, filterRwId, filterRtId])

  // Saat mode Duplicate dibuka, pindahkan kursor ke Tanggal Entry setelah form
  // selesai dirender, supaya user langsung memeriksa tanggal (lihat CSS highlight).
  useEffect(() => {
    if (!formOpen || !focusEntryDate) return
    const timer = window.setTimeout(() => {
      entryDateRef.current?.focus()
      entryDateRef.current?.scrollIntoView({ block: 'center' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [formOpen, focusEntryDate])

  // Bersihkan penanda Duplicate saat form ditutup (baik setelah simpan atau batal).
  useEffect(() => {
    if (formOpen) return
    setFocusEntryDate(false)
    setDuplicateSourceNumber(null)
  }, [formOpen])
  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / ENTRY_PAGE_SIZE))
  const safePage = Math.min(tablePage, totalPages)
  const pageStartIndex = (safePage - 1) * ENTRY_PAGE_SIZE
  const pageEntries = filteredEntries.slice(pageStartIndex, pageStartIndex + ENTRY_PAGE_SIZE)

  // Multi-select: pilih per baris atau seluruh baris halaman aktif.
  const pageAllSelected = pageEntries.length > 0 && pageEntries.every((entry) => selectedEntryIds.includes(entry.id))
  const selectedSet = new Set(selectedEntryIds)

  function toggleSelectEntry(entryId: string) {
    setNotice(null)
    setSelectedEntryIds((prev) => prev.includes(entryId) ? prev.filter((id) => id !== entryId) : [...prev, entryId])
  }

  function toggleSelectPage() {
    setNotice(null)
    const pageIds = pageEntries.map((entry) => entry.id)
    setSelectedEntryIds((prev) => pageAllSelected
      ? prev.filter((id) => !pageIds.includes(id))
      : Array.from(new Set([...prev, ...pageIds])))
  }

  // Hapus massal: dikerjakan per batch 100 id agar URL .in() tetap aman.
  // Eksekusi hanya boleh setelah panel konfirmasi teks "HAPUS" dibuka dan
  // diketik dengan benar — mencegah salah klik menghapus ratusan entry.
  async function deleteSelectedEntries() {
    if (!canBulkDelete || selectedEntryIds.length === 0 || !supabase) return
    if (!bulkConfirmOpen || bulkConfirmText.trim().toUpperCase() !== 'HAPUS') {
      setBulkConfirmOpen(true)
      return
    }
    setBulkConfirmOpen(false)
    setBulkConfirmText('')
    setBulkDeleting(true)
    const ids = [...selectedEntryIds]
    let failures: string[] = []
    try {
      failures = await deleteEntriesById(ids)
    } catch (err) {
      failures = [err instanceof Error ? err.message : 'koneksi bermasalah']
    } finally {
      setBulkDeleting(false)
    }
    setSelectedEntryIds([])
    if (failures.length > 0) window.alert(`Sebagian gagal menghapus: ${failures.join('; ')}`)
    void loadEntries()
  }

  // Duplicate: salin isi 1 entry terpilih ke form baru. Form dibuka dengan
  // `editing = null` sehingga tombol Simpan menjalankan INSERT (record baru,
  // primary key baru) dan tidak menyentuh data sumber.
  async function duplicateSelectedEntry() {
    if (duplicating) return
    if (selectedEntryIds.length === 0) {
      setNotice({ kind: 'warn', text: 'Belum ada data dipilih. Centang tepat 1 baris pada tabel, lalu klik Duplicate.' })
      return
    }
    if (selectedEntryIds.length > 1) {
      setNotice({
        kind: 'warn',
        text: `Duplicate hanya dapat dilakukan untuk 1 data dalam satu proses. Saat ini terpilih ${selectedEntryIds.length} baris — lepas centang sampai tersisa 1.`,
      })
      return
    }
    const source = entries.find((entry) => entry.id === selectedEntryIds[0])
    if (!source) {
      setNotice({ kind: 'warn', text: 'Data terpilih tidak ditemukan di daftar. Muat ulang daftar, lalu pilih kembali.' })
      return
    }
    if (!supabase) {
      setNotice({ kind: 'warn', text: 'Koneksi Supabase belum tersedia.' })
      return
    }

    setDuplicating(true)
    try {
      // Muat detail KK + jawaban kuesioner dari server (sama seperti Edit).
      const { data: fcs, error: fcErr } = await supabase
        .from('family_cards').select('*').eq('entry_id', source.id).order('kk_sequence')
      if (fcErr) throw fcErr
      const rawCards = (fcs ?? []) as any[]

      const cards: FamilyCard[] = rawCards.map((fc) => ({
        id: '',
        entryId: '',
        kkSequence: fc.kk_sequence,
        kkNumber: fc.kk_number,
        nikKepalaKeluarga: fc.nik_kepala_keluarga || '',
        kepalaKeluarga: fc.kepala_keluarga || '',
        address: fc.address,
        totalJiwa: fc.total_jiwa,
        jiwaMenetap: fc.jiwa_menetap,
        jambanCount: fc.jamban_count,
      }))

      let responses: QuestionnaireResponse[] = []
      if (rawCards.length > 0) {
        const { data: qrs, error: qrErr } = await supabase
          .from('questionnaire_responses').select('*').in('family_card_id', rawCards.map((c) => c.id))
        if (qrErr) throw qrErr
        // id dikosongkan (→ INSERT saat simpan) dan familyCardId dipetakan ke
        // id sementara `temp-<index>` sesuai indeks kartu di state.
        responses = ((qrs ?? []) as any[]).map((qr) => {
          const cardIndex = rawCards.findIndex((c) => c.id === qr.family_card_id)
          return {
            id: '',
            familyCardId: `temp-${cardIndex < 0 ? 0 : cardIndex}`,
            pillar: qr.pillar,
            questionCode: qr.question_code,
            answer: qr.answer,
          }
        })
      }

      const lockWilayah = profile?.role === 'kader'
      setEditing(null)
      setError('')
      setSelectedKelurahanId(source.kelurahanId || (lockWilayah ? profile?.kelurahanId || '' : ''))
      setSelectedRwId(source.rwId || (lockWilayah ? profile?.rwId || '' : ''))
      setSelectedRtId(source.rtId || (lockWilayah ? kaderDefaultRtId : ''))
      setCurrentKkIndex(0)
      setFamilyCards(cards)
      setQuestionnaireResponses(normalizeSingleChoiceResponses(responses))
      setDuplicateSourceNumber(source.entryNumber)
      setFocusEntryDate(true)
      setFormOpen(true)
      setSelectedEntryIds([])
      setNotice(null)
      void getNextEntryNumber()
    } catch (err) {
      console.error('Duplicate gagal memuat detail entry:', err)
      setNotice({
        kind: 'warn',
        text: `Gagal menyalin data entry: ${err instanceof Error ? err.message : 'koneksi bermasalah'}. Coba lagi.`,
      })
    } finally {
      setDuplicating(false)
    }
  }

  // Export mengikuti filter daftar yang aktif (termasuk filter tanggal),
  // lengkap dengan detail per KK dan semua jawaban kuesioner — bukan sekadar
  // ringkasan tabel. Sheet 1: satu baris per KK beserta jawaban Ya/Tidak untuk
  // setiap pertanyaan kuesioner. Sheet 2: ringkasan per entry (format lama).
  const [exporting, setExporting] = useState(false)
  async function exportExcel() {
    if (!supabase) { window.alert('Koneksi belum tersedia.'); return }
    if (filteredEntries.length === 0) { window.alert('Tidak ada data entry untuk diexport.'); return }
    setExporting(true)
    try {
      const header = ['No', 'Nomor Entry', 'Tanggal', 'Nama Penginput', 'Kelurahan', 'RW', 'RT', 'KK Pertama', 'Kepala Keluarga', 'NIK', 'Total KK', 'Total Jiwa', 'Jiwa Menetap', 'Total Jamban']
      const rows: (string | number)[][] = []
      filteredEntries.forEach((entry, idx) => {
        const kelName = entry.kelurahanId ? kelurahan.find(k => k.id === entry.kelurahanId)?.name : undefined
        const rwName = entry.rwId ? rw.find(r => r.id === entry.rwId)?.name : undefined
        const rtName = entry.rtId ? rt.find(r => r.id === entry.rtId)?.name : undefined
        const firstKk = entry.familyCards[0]
        const totalJamban = entry.familyCards.reduce((sum, fc) => sum + (fc.jambanCount || 0), 0)

        rows.push([
          idx + 1,
          entry.entryNumber,
          entry.entryDate,
          officerName(entry.officerId),
          kelName ?? '-',
          rwName ? `RW ${rwName}` : '-',
          rtName ? `RT ${rtName}` : '-',
          firstKk?.kkNumber || '-',
          firstKk?.kepalaKeluarga || '-',
          firstKk?.nikKepalaKeluarga || '-',
          entry.familyCards.length,
          entry.familyCards.reduce((sum, fc) => sum + (fc.totalJiwa || 0), 0),
          entry.familyCards.reduce((sum, fc) => sum + (fc.jiwaMenetap || 0), 0),
          totalJamban
        ])
      })

      // Ambil semua jawaban kuesioner secara berhalaman dengan konkurensi
      // terbatas (8 halaman sekaligus). Mengambil sekaligus per batch besar
      // terbukti membuat PostgREST kewalahan (HTTP 500/504 pada +-624rb baris).
      const cardIdSet = new Set(filteredEntries.flatMap((entry) => entry.familyCards.map((fc) => fc.id).filter(Boolean)))
      const answerByCard = new Map<string, Map<string, boolean>>()
      const ingestResponses = (pageRows: any[]) => {
        pageRows.forEach((row: any) => {
          const cardId = String(row.family_card_id ?? '')
          const code = String(row.question_code ?? '')
          if (!cardId || !code || !cardIdSet.has(cardId)) return
          if (!answerByCard.has(cardId)) answerByCard.set(cardId, new Map())
          answerByCard.get(cardId)!.set(code, row.answer === true)
        })
      }
      {
        // Via RPC set-based di server (export_questionnaire_responses): panggilan
        // per 1.000 KK, jauh lebih cepat daripada ribuan query batch dari browser
        // yang terbukti timeout pada 624rb baris karena evaluasi RLS per baris.
        const client = supabase
        const allCardIds = [...cardIdSet]
        const chunkSize = 1000
        for (let i = 0; i < allCardIds.length; i += chunkSize) {
          const chunk = allCardIds.slice(i, i + chunkSize)
          // PostgREST membatasi respons RPC maks. 1.000 baris — paginasi per chunk
          // sampai halaman terakhir tidak penuh.
          for (let from = 0; ; from += 1000) {
            const { data, error } = await client.rpc('export_questionnaire_responses', { p_card_ids: chunk }).range(from, from + 999)
            if (error) throw error
            ingestResponses((data ?? []) as any[])
            if (!data || data.length < 1000) break
          }
          setImportProgress(`Mengambil jawaban kuesioner ${Math.min(i + chunkSize, allCardIds.length)} dari ${allCardIds.length} KK…`)
        }
      }

      const codes = Object.keys(importQuestionPillar())
      const detailHeader = [
        'No', 'Nomor Entry', 'Tanggal', 'Nama Penginput', 'Kelurahan', 'RW', 'RT',
        'KK Ke-', 'No KK', 'Kepala Keluarga', 'NIK Kepala Keluarga', 'Alamat',
        'Total Jiwa', 'Jiwa Menetap', 'Jumlah Jamban', ...codes,
      ]
      const detailRows: (string | number)[][] = []
      let detailNo = 0
      filteredEntries.forEach((entry) => {
        const kelName = entry.kelurahanId ? kelurahan.find(k => k.id === entry.kelurahanId)?.name : undefined
        const rwName = entry.rwId ? rw.find(r => r.id === entry.rwId)?.name : undefined
        const rtName = entry.rtId ? rt.find(r => r.id === entry.rtId)?.name : undefined
        const base = [
          entry.entryNumber,
          entry.entryDate,
          officerName(entry.officerId),
          kelName ?? '-',
          rwName ? `RW ${rwName}` : '-',
          rtName ? `RT ${rtName}` : '-',
        ]
        const cards = entry.familyCards.length > 0 ? entry.familyCards : [null]
        cards.forEach((fc, fcIndex) => {
          detailNo += 1
          const answers = fc ? answerByCard.get(fc.id) : undefined
          detailRows.push([
            detailNo,
            ...base,
            fcIndex + 1,
            fc?.kkNumber || '-',
            fc?.kepalaKeluarga || '-',
            fc?.nikKepalaKeluarga || '-',
            fc?.address || '-',
            fc?.totalJiwa ?? 0,
            fc?.jiwaMenetap ?? 0,
            fc?.jambanCount ?? 0,
            ...codes.map((code) => {
              const value = answers?.get(code)
              return value === undefined ? '' : value ? 'Ya' : 'Tidak'
            }),
          ])
        })
      })

      const today = new Date().toISOString().slice(0, 10)
      const wb = XLSX.utils.book_new()
      const detailWs = XLSX.utils.aoa_to_sheet([detailHeader, ...detailRows])
      detailWs['!cols'] = detailHeader.map((_h, i) => ({ wch: i < 15 ? 20 : 13 }))
      XLSX.utils.book_append_sheet(wb, detailWs, 'Detail KK & Jawaban')
      const summaryWs = XLSX.utils.aoa_to_sheet([header, ...rows])
      summaryWs['!cols'] = header.map(() => ({ wch: 20 }))
      XLSX.utils.book_append_sheet(wb, summaryWs, 'Data Entry')
      XLSX.writeFile(wb, `data_entry_${today}.xlsx`)
    } catch (err) {
      console.error('Export Entry Data gagal:', err)
      window.alert(`Export gagal: ${err instanceof Error ? err.message : ((err as { message?: string })?.message ?? 'terjadi kesalahan saat mengambil data detail.')}`)
    } finally {
      setExporting(false)
      setImportProgress('')
    }
  }

  // --- Import Excel (validasi dulu, konfirmasi, baru simpan) ---
  const importInputRef = useRef<HTMLInputElement | null>(null)
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [pendingImport, setPendingImport] = useState<ImportGroup[] | null>(null)
  const [importing, setImporting] = useState(false)
  const [importProgress, setImportProgress] = useState('')

  function parseImportRows(rows: unknown[][]): { groups: ImportGroup[]; errors: string[] } {
    const errors: string[] = []
    const codeToPillar = importQuestionPillar()
    const header = (rows[0] ?? []).map((h) => String(h ?? '').trim())
    const colIndex: Record<string, number> = {}
    header.forEach((h, i) => { if (h && colIndex[h] === undefined) colIndex[h] = i })
    const missing = IMPORT_BASE_HEADERS.filter((h) => colIndex[h] === undefined)
    if (missing.length > 0) return { groups: [], errors: [`Header wajib tidak ditemukan: ${missing.join(', ')}. Unduh template terbaru.`] }
    const questionCols: Array<{ code: string; pillar: string; index: number }> = []
    header.forEach((h, i) => {
      if ((IMPORT_BASE_HEADERS as readonly string[]).includes(h)) return
      if (!h) return
      const pillar = codeToPillar[h]
      if (!pillar) errors.push(`Header tidak dikenal: "${h}". Hapus kolom ini atau gunakan kode pada sheet Panduan.`)
      else questionCols.push({ code: h, pillar, index: i })
    })
    if (errors.length > 0) return { groups: [], errors }
    const cell = (r: unknown[], name: string): unknown => {
      const v = r[colIndex[name]]
      return v === null || v === undefined ? '' : v
    }

    type StagedCard = ImportCard & { entryDate: string; kelurahanId: string; rwId: string; rtId: string; groupTag: string }
    const staged: StagedCard[] = []
    const isKader = profile?.role === 'kader'
    // Kader boleh memegang banyak RT dalam 1 RW & kelurahan yang sama.
    const kaderRtIds = isKader
      ? new Set<string>(profile?.rtIds?.length ? profile.rtIds : profile?.rtId ? [profile.rtId] : [])
      : null
    rows.slice(1).forEach((r, i) => {
      const rowNum = i + 2
      const rowArray = r as unknown[]
      if (rowArray.every((v) => String(v ?? '').trim() === '')) return
      const prefix = `Baris ${rowNum}:`
      const entryDate = parseImportDate(cell(rowArray, 'Tanggal (YYYY-MM-DD)'))
      if (!entryDate) { errors.push(`${prefix} Tanggal tidak valid (format YYYY-MM-DD).`); return }
      const kelName = cleanImportText(cell(rowArray, 'Kelurahan')).toLowerCase()
      const kel = kelurahan.find((k) => cleanImportText(k.name).toLowerCase() === kelName)
      if (!kel) { errors.push(`${prefix} Kelurahan tidak ditemukan.`); return }
      if (isKader && profile?.kelurahanId && kel.id !== profile.kelurahanId) { errors.push(`${prefix} di luar wilayah Anda.`); return }
      const rwName = cleanImportText(cell(rowArray, 'RW'))
      const rwInKel = rw.filter((w) => w.kelurahanId === kel.id)
      const rwItem = rwInKel.find((w) => cleanImportText(w.name) === rwName)
        ?? rwInKel.find((w) => normalizeRegionNumber(w.name) === normalizeRegionNumber(rwName))
      if (!rwItem) { errors.push(`${prefix} RW "${rwName || '-'}" tidak ditemukan di kelurahan ${kel.name}. Pastikan format sel RW di Excel adalah Teks bila memakai nol depan (mis. "01").`); return }
      if (isKader && profile?.rwId && rwItem.id !== profile.rwId) { errors.push(`${prefix} di luar wilayah Anda.`); return }
      const rtName = cleanImportText(cell(rowArray, 'RT'))
      const rtInRw = rt.filter((t) => t.rwId === rwItem.id)
      const rtItem = rtInRw.find((t) => cleanImportText(t.name) === rtName)
        ?? rtInRw.find((t) => normalizeRegionNumber(t.name) === normalizeRegionNumber(rtName))
      if (!rtItem) { errors.push(`${prefix} RT "${rtName || '-'}" tidak ditemukan di RW tersebut. Pastikan format sel RT di Excel adalah Teks bila memakai nol depan (mis. "01").`); return }
      if (kaderRtIds && kaderRtIds.size > 0 && !kaderRtIds.has(rtItem.id)) { errors.push(`${prefix} di luar wilayah Anda.`); return }
      const kkNumber = String(cell(rowArray, 'No KK (16 digit)')).replace(/\D/g, '').slice(0, 16)
      if (!kkNumber) { errors.push(`${prefix} No KK wajib diisi (angka, maks 16 digit).`); return }
      const name = String(cell(rowArray, 'Nama Kepala Keluarga')).trim()
      if (!name) { errors.push(`${prefix} Nama Kepala Keluarga wajib diisi.`); return }
      const nikRaw = String(cell(rowArray, 'NIK Kepala Keluarga')).replace(/\D/g, '').slice(0, 16)
      const nikInput = String(cell(rowArray, 'NIK Kepala Keluarga')).trim()
      if (nikInput && !/^\d{1,16}$/.test(nikInput)) { errors.push(`${prefix} NIK harus angka maks 16 digit.`); return }
      const totalJiwa = parseImportInt(cell(rowArray, 'Total Jiwa'))
      const jiwaMenetap = parseImportInt(cell(rowArray, 'Jiwa Menetap'))
      const jambanCount = parseImportInt(cell(rowArray, 'Jumlah Jamban'))
      if (totalJiwa === null || jiwaMenetap === null || jambanCount === null) { errors.push(`${prefix} Total Jiwa / Jiwa Menetap / Jumlah Jamban harus angka ≥ 0.`); return }
      if (jiwaMenetap > totalJiwa) { errors.push(`${prefix} Jiwa Menetap tidak boleh melebihi Total Jiwa.`); return }
      const answers: ImportAnswer[] = []
      let rowOk = true
      questionCols.forEach((q) => {
        const parsed = parseImportBool(rowArray[q.index])
        if (parsed === 'invalid') { errors.push(`${prefix} jawaban "${q.code}" harus Ya/Tidak (atau dikosongkan).`); rowOk = false }
        else if (parsed !== null) answers.push({ pillar: q.pillar, code: q.code, answer: parsed })
      })
      if (!rowOk) return
      staged.push({
        rowNum, entryDate, kelurahanId: kel.id, rwId: rwItem.id, rtId: rtItem.id,
        groupTag: String(cell(rowArray, 'Kelompok Entry')).trim(),
        kkNumber, nik: nikRaw, name, address: String(cell(rowArray, 'Alamat')).trim(),
        totalJiwa, jiwaMenetap, jambanCount, answers,
      })
    })
    if (errors.length > 0) return { groups: [], errors }
    if (staged.length === 0) return { groups: [], errors: ['Tidak ada baris data. Isi sheet Data mengikuti template.'] }

    // Samakan tanggal + wilayah + kelompok = 1 entry (maks 20 KK seperti form).
    // Kelompok kosong = tiap baris menjadi entry sendiri.
    const groupMap = new Map<string, StagedCard[]>()
    staged.forEach((s, idx) => {
      const key = s.groupTag ? [s.entryDate, s.kelurahanId, s.rwId, s.rtId, s.groupTag].join('|') : `single-${idx}`
      const arr = groupMap.get(key) || []
      arr.push(s)
      groupMap.set(key, arr)
    })
    const groups: ImportGroup[] = []
    groupMap.forEach((cards) => {
      if (cards.length > 20) { errors.push(`Kelompok entry tanggal ${cards[0].entryDate} berisi ${cards.length} KK (maksimal 20 seperti form).`); return }
      const warnings: string[] = []
      // Samakan rule form: kelompok pilihan tunggal hanya 1 jawaban Ya (sisanya
      // jadi Tidak). Pertanyaan checkbox (praktik sumber air, fasilitas jamban)
      // boleh banyak Ya.
      const normalized = cards.map((c) => {
        const seen = new Set<string>()
        const answers = c.answers.map((a) => {
          if (!isSingleChoiceQuestion(a.pillar, a.code) || !a.answer) return a
          if (seen.has(a.pillar)) {
            warnings.push(`Baris ${c.rowNum}: ${a.pillar === 'sumber_air' ? 'jenis sumber air' : `pilar ${a.pillar}`} hanya boleh 1 jawaban Ya — "${a.code}" dianggap Tidak.`)
            return { ...a, answer: false }
          }
          seen.add(a.pillar)
          return a
        })
        return { ...c, answers }
      })
      groups.push({
        key: [cards[0].entryDate, cards[0].kelurahanId, cards[0].rwId, cards[0].rtId, cards[0].groupTag || `single-${cards[0].rowNum}`].join('|'),
        entryDate: cards[0].entryDate, kelurahanId: cards[0].kelurahanId, rwId: cards[0].rwId, rtId: cards[0].rtId,
        cards: normalized, warnings,
      })
    })
    if (errors.length > 0) return { groups: [], errors }
    return { groups, errors }
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setImportErrors([])
    setPendingImport(null)
    try {
      const buf = await file.arrayBuffer()
      const wb = XLSX.read(buf, { type: 'array' })
      const ws = wb.Sheets['Data'] ?? wb.Sheets[wb.SheetNames[0]]
      if (!ws) { setImportErrors(['Sheet tidak ditemukan di file.']); return }
      const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: false }) as unknown[][]
      const { groups, errors } = parseImportRows(rows)
      if (errors.length > 0) { setImportErrors(errors); return }
      setPendingImport(groups)
    } catch (err) {
      setImportErrors([err instanceof Error ? `Gagal membaca file: ${err.message}` : 'Gagal membaca file.'])
    } finally {
      if (importInputRef.current) importInputRef.current.value = ''
    }
  }

  async function executeImport() {
    if (!supabase || !profile || !pendingImport || pendingImport.length === 0) return
    setImporting(true)
    setImportProgress('')
    try {
      let localMax = entries.length > 0 ? Math.max(...entries.map((e) => e.entryNumber).filter(Number.isFinite)) : 0
      for (let gi = 0; gi < pendingImport.length; gi++) {
        const g = pendingImport[gi]
        setImportProgress(`Menyimpan entry ${gi + 1} dari ${pendingImport.length}…`)
        // Nomor entry mengikuti rule form (RPC per petugas, fallback lokal)
        let entryNumber = localMax + 1
        try {
          const { data } = await supabase.rpc('get_next_entry_number', { officer_id: profile.id })
          const rpcValue = Number(data)
          if (Number.isFinite(rpcValue) && rpcValue > 0) entryNumber = Math.max(Math.trunc(rpcValue), localMax + 1)
        } catch { /* pakai fallback lokal */ }
        const { data: newEntry, error: entryError } = await supabase.from('entries').insert({
          entry_number: entryNumber,
          entry_date: g.entryDate,
          officer_id: profile.id,
          created_by: profile.id,
          kelurahan_id: g.kelurahanId,
          rw_id: g.rwId,
          rt_id: g.rtId,
        }).select().single()
        if (entryError || !newEntry) throw new Error(`Gagal menyimpan entry tanggal ${g.entryDate}: ${entryError?.message || 'unknown'}`)
        localMax = Math.max(localMax, entryNumber)
        const fcPayload = g.cards.map((c, idx) => ({
          entry_id: newEntry.id,
          kk_sequence: idx + 1,
          kk_number: c.kkNumber,
          nik_kepala_keluarga: c.nik,
          kepala_keluarga: c.name,
          address: c.address,
          total_jiwa: c.totalJiwa,
          jiwa_menetap: c.jiwaMenetap,
          jamban_count: c.jambanCount,
        }))
        const { data: newFcs, error: fcError } = await supabase.from('family_cards').insert(fcPayload).select()
        if (fcError || !newFcs) throw new Error(`Gagal menyimpan KK tanggal ${g.entryDate}: ${fcError?.message || 'unknown'}`)
        const orderedFcs = [...(newFcs as Array<{ id: string; kk_sequence: number }>)].sort((a, b) => a.kk_sequence - b.kk_sequence)
        const qrPayload: Array<{ family_card_id: string; pillar: string; question_code: string; answer: boolean }> = []
        orderedFcs.forEach((fc, idx) => {
          g.cards[idx].answers.forEach((a) => {
            qrPayload.push({ family_card_id: fc.id, pillar: a.pillar, question_code: a.code, answer: a.answer })
          })
        })
        if (qrPayload.length > 0) {
          const { error: qrError } = await supabase.from('questionnaire_responses').insert(qrPayload)
          if (qrError) throw new Error(`Gagal menyimpan kuesioner tanggal ${g.entryDate}: ${qrError.message}`)
        }
      }
      const totalKk = pendingImport.reduce((sum, g) => sum + g.cards.length, 0)
      setPendingImport(null)
      setImportProgress('')
      window.alert(`Import selesai: ${pendingImport.length} entry, ${totalKk} KK tersimpan.`)
      void loadEntries()
    } catch (err) {
      setImportErrors([err instanceof Error ? err.message : 'Import gagal.'])
    } finally {
      setImporting(false)
    }
  }

  async function openDetail(entry: Entry) {
    // Muat detail lengkap (termasuk jawaban kuesioner) saat dibuka.
    if (!supabase) { setViewEntry(entry); return }
    try {
      const { data: fcs, error: fcErr } = await supabase
        .from('family_cards').select('*').eq('entry_id', entry.id).order('kk_sequence')
      if (fcErr) throw fcErr
      const cards: FamilyCard[] = ((fcs ?? []) as any[]).map((fc: any) => ({
        id: fc.id, entryId: fc.entry_id, kkSequence: fc.kk_sequence, kkNumber: fc.kk_number,
        nikKepalaKeluarga: fc.nik_kepala_keluarga || '', kepalaKeluarga: fc.kepala_keluarga || '',
        address: fc.address, totalJiwa: fc.total_jiwa, jiwaMenetap: fc.jiwa_menetap, jambanCount: fc.jamban_count,
      }))
      const cardIds = cards.map((c) => c.id)
      let responses: QuestionnaireResponse[] = []
      if (cardIds.length > 0) {
        const { data: qrs, error: qrErr } = await supabase
          .from('questionnaire_responses').select('*').in('family_card_id', cardIds)
        if (qrErr) throw qrErr
        responses = ((qrs ?? []) as any[]).map((qr: any) => ({
          id: qr.id, familyCardId: qr.family_card_id, pillar: qr.pillar, questionCode: qr.question_code, answer: qr.answer,
        }))
      }
      setViewEntry({ ...entry, familyCards: cards.length > 0 ? cards : entry.familyCards, questionnaireResponses: responses })
    } catch (err) {
      console.error('Gagal memuat detail entry:', err)
      setViewEntry(entry)
    }
  }

  async function openForm(entry?: Entry) {
    setEditing(entry ?? null)
    setError('')
    const lockWilayah = profile?.role === 'kader'
    setSelectedKelurahanId(entry?.kelurahanId || (lockWilayah ? profile?.kelurahanId || '' : ''))
    setSelectedRwId(entry?.rwId || (lockWilayah ? profile?.rwId || '' : ''))
    setSelectedRtId(entry?.rtId || (lockWilayah ? kaderDefaultRtId : ''))
    setCurrentKkIndex(0)
    if (!entry) {
      setFamilyCards([])
      setQuestionnaireResponses([])
      setFormOpen(true)
      void getNextEntryNumber()
      return
    }
    // Muat detail dari server SEBELUM form dibuka agar jawaban kuesioner
    // langsung utuh saat tampil (daftar tidak lagi menyimpan jawaban).
    if (!supabase) { window.alert('Koneksi Supabase belum tersedia.'); return }
    try {
      const { data: fcs, error: fcErr } = await supabase
        .from('family_cards').select('*').eq('entry_id', entry.id).order('kk_sequence')
      if (fcErr) throw fcErr
      const cards: FamilyCard[] = ((fcs ?? []) as any[]).map((fc: any) => ({
        id: fc.id,
        entryId: fc.entry_id,
        kkSequence: fc.kk_sequence,
        kkNumber: fc.kk_number,
        nikKepalaKeluarga: fc.nik_kepala_keluarga || '',
        kepalaKeluarga: fc.kepala_keluarga || '',
        address: fc.address,
        totalJiwa: fc.total_jiwa,
        jiwaMenetap: fc.jiwa_menetap,
        jambanCount: fc.jamban_count,
      }))
      const cardIds = cards.map((c) => c.id)
      let responses: QuestionnaireResponse[] = []
      if (cardIds.length > 0) {
        const { data: qrs, error: qrErr } = await supabase
          .from('questionnaire_responses').select('*').in('family_card_id', cardIds)
        if (qrErr) throw qrErr
        responses = ((qrs ?? []) as any[]).map((qr: any) => ({
          id: qr.id,
          familyCardId: qr.family_card_id,
          pillar: qr.pillar,
          questionCode: qr.question_code,
          answer: qr.answer,
        }))
      }
      setFamilyCards(cards)
      setQuestionnaireResponses(normalizeSingleChoiceResponses(responses))
      setFormOpen(true)
    } catch (loadErr) {
      console.error('Gagal memuat detail entry untuk edit:', loadErr)
      // Alert supaya pesan tidak menempel di state error (yang menutupi halaman setelah form ditutup).
      window.alert(`Gagal memuat jawaban kuesioner entry ini: ${loadErr instanceof Error ? loadErr.message : 'koneksi bermasalah'}. Coba lagi.`)
    }
  }

  function addFamilyCard() {
    if (familyCards.length >= 20) {
      window.alert('Maksimal 20 kartu keluarga per entry')
      return
    }
    setFamilyCards([...familyCards, {
      id: '',
      entryId: '',
      kkSequence: familyCards.length + 1,
      kkNumber: '',
      nikKepalaKeluarga: '',
      kepalaKeluarga: '',
      address: '',
      totalJiwa: 0,
      jiwaMenetap: 0,
      jambanCount: 0
    }])
    setCurrentKkIndex(familyCards.length)
  }

  function removeFamilyCard(index: number) {
    setFamilyCards(familyCards.filter((_, i) => i !== index))
    setQuestionnaireResponses(questionnaireResponses.filter(qr => {
      const fc = familyCards[index]
      return qr.familyCardId !== fc.id
    }))
    if (currentKkIndex >= familyCards.length - 1) {
      setCurrentKkIndex(Math.max(0, familyCards.length - 2))
    }
  }

  function handleQuestionnaireChange(pillar: string, questionCode: string, answer: boolean) {
    const currentFc = familyCards[currentKkIndex]
    // Use temporary ID for unsaved family cards
    const tempFamilyCardId = currentFc.id || `temp-${currentKkIndex}`

    setQuestionnaireResponses(prev => {
      const existing = prev.find(qr => qr.familyCardId === tempFamilyCardId && qr.pillar === pillar && qr.questionCode === questionCode)
      if (existing) {
        return prev.map(qr => 
          qr.familyCardId === tempFamilyCardId && qr.pillar === pillar && qr.questionCode === questionCode
            ? { ...qr, answer }
            : qr
        )
      }
      return [...prev, {
        id: '',
        familyCardId: tempFamilyCardId,
        pillar,
        questionCode,
        answer
      }]
    })
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !profile) {
      setError('Supabase atau profil tidak tersedia')
      return
    }
    const data = new FormData(event.currentTarget)
    
    setSubmitting(true)
    setError('')

    try {
      let entryId = editing?.id

      if (!editing) {
        const formEntryNumber = Number(data.get('entryNumber'))
        const entryNumber = Number.isFinite(formEntryNumber) && formEntryNumber > 0
          ? Math.trunc(formEntryNumber)
          : Number.isFinite(nextEntryNumber) && nextEntryNumber > 0
            ? Math.trunc(nextEntryNumber)
            : 1

        // Create entry
        const { data: newEntry, error: entryError } = await supabase.from('entries').insert({
          entry_number: entryNumber,
          entry_date: String(data.get('entryDate')),
          officer_id: profile.id,
          created_by: profile.id,
          kelurahan_id: selectedKelurahanId,
          rw_id: selectedRwId,
          rt_id: selectedRtId
        }).select().single()

        if (entryError || !newEntry) {
          console.error('Entry creation error:', entryError)
          setError(entryError?.message || 'Gagal membuat entry')
          setSubmitting(false)
          return
        }
        entryId = newEntry.id
        console.log('Entry created successfully:', entryId)
      } else {
        // Update entry
        const { error: entryError } = await supabase.from('entries').update({
          entry_date: String(data.get('entryDate')),
          kelurahan_id: selectedKelurahanId,
          rw_id: selectedRwId,
          rt_id: selectedRtId
        }).eq('id', editing.id)

        if (entryError) {
          console.error('Entry update error:', entryError)
          setError(entryError.message)
          setSubmitting(false)
          return
        }
        console.log('Entry updated successfully:', editing.id)
      }

      // Handle family cards
      for (const fc of familyCards) {
        let fcId = fc.id
        if (!fc.id) {
          const { data: newFc, error: fcError } = await supabase.from('family_cards').insert({
            entry_id: entryId,
            kk_sequence: fc.kkSequence,
            kk_number: fc.kkNumber,
            nik_kepala_keluarga: fc.nikKepalaKeluarga,
            kepala_keluarga: fc.kepalaKeluarga,
            address: fc.address,
            total_jiwa: fc.totalJiwa,
            jiwa_menetap: fc.jiwaMenetap,
            jamban_count: fc.jambanCount
          }).select().single()

          if (fcError || !newFc) {
            console.error('Family card creation error:', fcError)
            setError(fcError?.message || 'Gagal membuat kartu keluarga')
            setSubmitting(false)
            return
          }
          fcId = newFc.id
          console.log('Family card created successfully:', fcId)
        } else {
          // Update existing family card
          const { error: fcUpdateError } = await supabase.from('family_cards').update({
            kk_sequence: fc.kkSequence,
            kk_number: fc.kkNumber,
            nik_kepala_keluarga: fc.nikKepalaKeluarga,
            kepala_keluarga: fc.kepalaKeluarga,
            address: fc.address,
            total_jiwa: fc.totalJiwa,
            jiwa_menetap: fc.jiwaMenetap,
            jamban_count: fc.jambanCount
          }).eq('id', fc.id)

          if (fcUpdateError) {
            console.error('Family card update error:', fcUpdateError)
            setError(fcUpdateError.message || 'Gagal mengupdate kartu keluarga')
            setSubmitting(false)
            return
          }
          console.log('Family card updated successfully:', fc.id)
        }

        // Handle questionnaire responses for this family card
        const tempFcId = fc.id || `temp-${familyCards.indexOf(fc)}`
        const relevantResponses = questionnaireResponses.filter(q => q.familyCardId === fc.id || q.familyCardId === fcId || q.familyCardId === tempFcId)
        for (const qr of relevantResponses) {
          if (!qr.id) {
            const { error: qrError } = await supabase.from('questionnaire_responses').insert({
              family_card_id: fcId,
              pillar: qr.pillar,
              question_code: qr.questionCode,
              answer: qr.answer
            })
            if (qrError) {
              console.error('Questionnaire response creation error:', qrError)
            }
          } else {
            const { error: qrError } = await supabase.from('questionnaire_responses').update({ answer: qr.answer }).eq('id', qr.id)
            if (qrError) {
              console.error('Questionnaire response update error:', qrError)
            }
          }
        }
      }

      setFormOpen(false)
      void loadEntries()
      void getNextEntryNumber()
    } catch (err) {
      console.error('Submit error:', err)
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan')
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteEntry(entry: Entry) {
    if (!window.confirm(`Hapus entry nomor ${entry.entryNumber}?`)) return
    if (!supabase) return

    const failures = await deleteEntriesById([entry.id])
    if (failures.length > 0) {
      window.alert(`Gagal menghapus entry: ${failures.join('; ')}`)
      return
    }
    void loadEntries()
  }

  if (loading) return <main className="auth-shell"><p className="auth-loading">Memuat data entry…</p></main>

  if (error && !formOpen) return <section className="master-page">
    <div className="page-heading">
      <div>
        <p className="eyebrow">{entryEyebrow}</p>
        <h1>Data Rumah & Keluarga</h1>
        <p>Kelola data entry kader/relawan dengan auto-filter wilayah.</p>
      </div>
      <button className="primary" onClick={() => openForm()} type="button">+ Tambah Entry</button>
    </div>
    <div className="error-message">{error}</div>
    <button className="text-button" onClick={() => { setError(''); void loadEntries() }} type="button">Coba lagi</button>
  </section>

  return <section className="master-page">
    {!formOpen && (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{entryEyebrow}</p>
        <h1>Data Rumah & Keluarga</h1>
        <p>Kelola data entry kader/relawan dengan auto-filter wilayah.</p>
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <button className="secondary" onClick={() => void exportExcel()} type="button" disabled={filteredEntries.length === 0 || exporting}>{exporting ? (importProgress || 'Mengekspor…') : 'Export Excel'}</button>
        <button className="secondary" onClick={downloadEntryImportTemplate} type="button">Download Template</button>
        <button className="secondary" onClick={() => importInputRef.current?.click()} type="button" disabled={importing}>Import Excel</button>
        <button className="primary" onClick={() => openForm()} type="button">+ Tambah Entry</button>
        <input ref={importInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleImportFile} style={{ display: 'none' }} />
      </div>
    </div>
    )}

    {!formOpen && importErrors.length > 0 && (
      <div className="form-section" style={{ borderColor: '#fecaca' }}>
        <h2>Import dibatalkan — perbaiki dulu ({importErrors.length} masalah)</h2>
        <ul style={{ margin: '12px 0', paddingLeft: '20px', color: '#b91c1c', fontSize: '13px', maxHeight: '220px', overflowY: 'auto', display: 'grid', gap: '4px' }}>
          {importErrors.slice(0, 30).map((msg, i) => <li key={i}>{msg}</li>)}
        </ul>
        {importErrors.length > 30 && <p style={{ color: 'var(--muted)', fontSize: '12px' }}>…dan {importErrors.length - 30} masalah lainnya.</p>}
        <div className="form-actions">
          <button className="secondary" onClick={() => setImportErrors([])} type="button">Tutup</button>
        </div>
      </div>
    )}

    {!formOpen && pendingImport && (
      <div className="form-section">
        <h2>Konfirmasi import</h2>
        <p style={{ color: 'var(--muted)', fontSize: '13px' }}>
          Siap menyimpan {pendingImport.length} entry dengan {pendingImport.reduce((s, g) => s + g.cards.length, 0)} KK
          {' '}dan {pendingImport.reduce((s, g) => s + g.cards.reduce((a, c) => a + c.answers.length, 0), 0)} jawaban kuesioner
          {' '}sebagai {profile?.fullName || 'petugas'}.
        </p>
        {pendingImport.flatMap((g) => g.warnings).length > 0 && (
          <ul style={{ margin: '12px 0', paddingLeft: '20px', color: '#92400e', fontSize: '13px', display: 'grid', gap: '4px' }}>
            {pendingImport.flatMap((g) => g.warnings).slice(0, 10).map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        )}
        {importProgress && <p style={{ fontSize: '13px', fontWeight: 600 }}>{importProgress}</p>}
        <div className="form-actions">
          <button className="secondary" onClick={() => setPendingImport(null)} type="button" disabled={importing}>Batal</button>
          <button className="primary" onClick={() => void executeImport()} type="button" disabled={importing}>{importing ? 'Mengimpor…' : 'Konfirmasi & Impor'}</button>
        </div>
      </div>
    )}

    {formOpen && <form className="entry-form compact-form" onSubmit={submit}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">{entryEyebrow}</p>
          <h1>{editing ? 'Edit' : duplicateSourceNumber !== null ? 'Duplicate' : 'Tambah'} Entry</h1>
          <p>Lengkapi data entry dengan kartu keluarga dan questionnaire.</p>
        </div>
        <button className="secondary" onClick={() => setFormOpen(false)} type="button">← Kembali ke daftar</button>
      </div>
      {error && <div className="error-message">{error}</div>}
      {duplicateSourceNumber !== null && (
        <div className="duplicate-banner" role="status">
          <strong>Salinan dari entry #{duplicateSourceNumber}.</strong>{' '}
          Seluruh KK dan jawaban kuesioner disalin sebagai <strong>entry baru</strong> (data sumber tidak diubah).
          Periksa <strong>Tanggal Entry</strong> di bawah — sudah terisi tanggal hari ini.
        </div>
      )}

      <section className="form-section">
        <h2>Informasi Entry</h2>
        <div className="form-grid form-grid--3">
          <label>No. Urut Entry<input name="entryNumber" value={editing?.entryNumber || nextEntryNumber} disabled /></label>
          <label className={focusEntryDate ? 'is-duplicate-field' : ''}>
            Tanggal Entry
            <input
              ref={entryDateRef}
              name="entryDate"
              type="date"
              defaultValue={editing?.entryDate || new Date().toISOString().split('T')[0]}
              required
              className={focusEntryDate ? 'duplicate-date-input' : undefined}
            />
            {focusEntryDate && <small className="duplicate-hint">Tanggal hari ini — periksa/ubah dulu sebelum menyimpan.</small>}
          </label>
          <label>Nama Petugas<input value={profile?.fullName || ''} disabled /></label>
          <label>Kelurahan
            <select value={selectedKelurahanId} onChange={(e) => { setSelectedKelurahanId(e.target.value); setSelectedRwId(''); setSelectedRtId('') }} required disabled={scopeByProfile && !!profile?.kelurahanId}>
              <option value="">Pilih kelurahan</option>
              {userKelurahan.length === 0 ? <option value="" disabled>Tidak ada data kelurahan</option> : userKelurahan.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </label>
          <label>RW
            <select value={selectedRwId} onChange={(e) => { setSelectedRwId(e.target.value); setSelectedRtId('') }} disabled={!selectedKelurahanId || (scopeByProfile && !!profile?.rwId)} required>
              <option value="">{selectedKelurahanId ? 'Pilih RW' : 'Pilih kelurahan terlebih dahulu'}</option>
              {userRw.filter(r => !selectedKelurahanId || r.kelurahanId === selectedKelurahanId).map(r => <option key={r.id} value={r.id}>RW {r.name}</option>)}
            </select>
          </label>
          <label>RT
            <select value={selectedRtId} onChange={(e) => setSelectedRtId(e.target.value)} disabled={!selectedRwId} required>
              <option value="">{selectedRwId ? 'Pilih RT' : 'Pilih RW terlebih dahulu'}</option>
              {userRt.filter(r => !selectedRwId || r.rwId === selectedRwId).map(r => <option key={r.id} value={r.id}>RT {r.name}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="form-section">
        <div className="section-title">
          <div><h2>Kartu Keluarga</h2><p>Tambahkan kartu keluarga (max 20) dalam satu entry</p></div>
          <button className="text-button" onClick={addFamilyCard} type="button">+ Tambah KK</button>
        </div>

        {familyCards.length === 0 && <div className="empty-state"><span>♙</span><h2>Belum ada kartu keluarga</h2><p>Klik tombol di atas untuk menambahkan kartu keluarga.</p></div>}

        {familyCards.map((fc, index) => (
          <div key={index} className="kk-card" style={{ border: currentKkIndex === index ? '2px solid #007bff' : '1px solid #ddd', padding: '12px', marginBottom: '10px', borderRadius: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <strong>{index === 0 ? '🏠 Kepala Keluarga Utama' : `KK #${fc.kkSequence}`}</strong>
              <button className="text-button" onClick={() => removeFamilyCard(index)} type="button">Hapus</button>
            </div>
            <div className="form-grid">
              <label>No. KK<input value={fc.kkNumber} onChange={(e) => {
                const updated = [...familyCards]
                updated[index].kkNumber = e.target.value.replace(/\D/g, '').slice(0, 16)
                setFamilyCards(updated)
              }} inputMode="numeric" maxLength={16} placeholder="Maksimal 16 digit nomor KK" required /></label>
              <label>NIK Kepala Keluarga<input value={fc.nikKepalaKeluarga} onChange={(e) => {
                const updated = [...familyCards]
                updated[index].nikKepalaKeluarga = e.target.value.replace(/\D/g, '').slice(0, 16)
                setFamilyCards(updated)
              }} inputMode="numeric" maxLength={16} placeholder="Maksimal 16 digit NIK kepala keluarga" /></label>
              <label>Nama Kepala Keluarga<input value={fc.kepalaKeluarga} onChange={(e) => {
                const updated = [...familyCards]
                updated[index].kepalaKeluarga = e.target.value
                setFamilyCards(updated)
              }} placeholder="Nama lengkap kepala keluarga" required /></label>
              <label>Alamat<textarea value={fc.address} onChange={(e) => {
                const updated = [...familyCards]
                updated[index].address = e.target.value
                setFamilyCards(updated)
              }} rows={2} placeholder="Alamat lengkap" /></label>
              <label>Jumlah Jiwa<input type="number" value={fc.totalJiwa || ''} onChange={(e) => {
                const updated = [...familyCards]
                updated[index].totalJiwa = parseInt(e.target.value) || 0
                setFamilyCards(updated)
              }} inputMode="numeric" /></label>
              <label>Jiwa Menetap<input type="number" value={fc.jiwaMenetap || ''} onChange={(e) => {
                const updated = [...familyCards]
                updated[index].jiwaMenetap = parseInt(e.target.value) || 0
                setFamilyCards(updated)
              }} inputMode="numeric" /></label>
              <label>Jumlah Sarana Jamban<input type="number" value={fc.jambanCount || ''} onChange={(e) => {
                const updated = [...familyCards]
                updated[index].jambanCount = parseInt(e.target.value) || 0
                setFamilyCards(updated)
              }} inputMode="numeric" /></label>
            </div>

            <button className="text-button" onClick={() => setCurrentKkIndex(index)} type="button">
              {currentKkIndex === index ? 'Sedang mengisi questionnaire' : 'Isi questionnaire untuk KK ini'}
            </button>

            {currentKkIndex === index && (
              <div style={{ marginTop: '12px' }}>
                {Object.entries(questionnaireData).map(([pillar, questions]) => {
                  const singleQuestions = questions.filter(q => isSingleChoiceQuestion(pillar, q.code))
                  const multiQuestions = questions.filter(q => !isSingleChoiceQuestion(pillar, q.code))
                  const isMixed = singleQuestions.length > 0 && multiQuestions.length > 0
                  const renderQuestion = (q: Question) => {
                    const isSingle = isSingleChoiceQuestion(pillar, q.code)
                    const tempFamilyCardId = fc.id || `temp-${index}`
                    return (
                      <div key={q.code} style={{ marginBottom: '6px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <input
                            type={isSingle ? 'radio' : 'checkbox'}
                            name={isSingle ? `${pillar}-${tempFamilyCardId}` : undefined}
                            checked={questionnaireResponses.find(qr => 
                              qr.familyCardId === tempFamilyCardId && qr.pillar === pillar && qr.questionCode === q.code
                            )?.answer || false}
                            onChange={(e) => {
                              if (isSingle) {
                                setQuestionnaireResponses(prev => {
                                  // Kelompok pilihan tunggal = pertanyaan radio pada pilar
                                  // ini saja (praktik sumber air yang checkbox tidak ikut).
                                  const sameGroup = (qr: QuestionnaireResponse) =>
                                    qr.familyCardId === tempFamilyCardId && qr.pillar === pillar && isSingleChoiceQuestion(qr.pillar, qr.questionCode)
                                  const existing = prev.filter(sameGroup)
                                  // Jawaban lama yang sudah tersimpan (punya id) tetap
                                  // dipertahankan di state agar disimpan ulang sebagai
                                  // Tidak — jangan dihapus, atau baris lamanya tidak
                                  // pernah ikut diupdate dan tetap Ya di database.
                                  const stored = existing.filter((qr) => qr.questionCode !== q.code && qr.id !== '')
                                  if (existing.some((qr) => qr.questionCode === q.code)) {
                                    return prev.map((qr) =>
                                      sameGroup(qr) ? { ...qr, answer: qr.questionCode === q.code } : qr,
                                    )
                                  }
                                  return [
                                    ...prev.filter((qr) => !sameGroup(qr)),
                                    ...stored.map((qr) => ({ ...qr, answer: false })),
                                    { id: '', familyCardId: tempFamilyCardId, pillar, questionCode: q.code, answer: true },
                                  ]
                                })
                              } else {
                                // Checkbox: boleh pilih lebih dari satu
                                handleQuestionnaireChange(pillar, q.code, e.target.checked)
                              }
                            }}
                          />
                          {q.text}
                        </label>
                      </div>
                    )
                  }
                  return (
                    <div key={pillar} style={{ marginBottom: '14px' }}>
                      <h3 style={{ marginBottom: '8px', textTransform: 'capitalize' }}>
                        {pillar === 'fasilitas_jamban' ? 'Fasilitas Jamban' : pillar.replace('_', ' ')}
                        {!isMixed && singleQuestions.length > 0 && <span style={{ marginLeft: '8px', fontSize: '12px', fontWeight: 400, textTransform: 'none', color: 'var(--muted)' }}>(pilih salah satu)</span>}
                      </h3>
                      {isMixed ? (
                        <>
                          <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>
                            Jenis Sumber Air
                            <span style={{ marginLeft: '8px', fontSize: '12px', fontWeight: 400, color: 'var(--muted)' }}>(pilih salah satu)</span>
                          </div>
                          {singleQuestions.map(renderQuestion)}
                          <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px', marginTop: '10px' }}>
                            Praktik Pengolahan &amp; Penyimpanan
                            <span style={{ marginLeft: '8px', fontSize: '12px', fontWeight: 400, color: 'var(--muted)' }}>(boleh pilih lebih dari satu)</span>
                          </div>
                          {multiQuestions.map(renderQuestion)}
                        </>
                      ) : (
                        questions.map(renderQuestion)
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ))}
      </section>

      <div className="form-actions" style={{ marginTop: '16px' }}>
        <button className="secondary" onClick={() => setFormOpen(false)} type="button">Kembali</button>
        <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan...' : 'Simpan'}</button>
      </div>
    </form>}

    {!formOpen && entries.length === 0 && <div className="empty-state"><span>⌂</span><h2>Belum ada data entry</h2><p>Klik tombol di atas untuk menambahkan data entry baru.</p></div>}

    {!formOpen && entries.length > 0 && (
      <>
        {/* Filter Pencarian & Rentang Tanggal (versi ringkas) */}
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Pencarian
              <input 
                type="text" 
                value={searchKeyword} 
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Cari nomor entry, tanggal, lokasi, KK, nama, atau NIK..." 
              />
            </label>
            <label>Kelurahan
              <select
                value={filterKelurahanId}
                onChange={(e) => { setFilterKelurahanId(e.target.value); setFilterRwId(''); setFilterRtId('') }}
                disabled={scopeByProfile && !!profile?.kelurahanId}
              >
                <option value="">{scopeByProfile && profile?.kelurahanId ? 'Kelurahan' : 'Semua Kelurahan'}</option>
                {userKelurahan.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select>
            </label>
            <label>RW
              <select
                value={filterRwId}
                onChange={(e) => { setFilterRwId(e.target.value); setFilterRtId('') }}
                disabled={!filterKelurahanId || (scopeByProfile && !!profile?.rwId)}
              >
                <option value="">{filterKelurahanId ? 'Semua RW' : 'Pilih kelurahan terlebih dahulu'}</option>
                {filterRwOptions.map(r => <option key={r.id} value={r.id}>RW {r.name}</option>)}
              </select>
            </label>
            <label>RT
              <select
                value={filterRtId}
                onChange={(e) => setFilterRtId(e.target.value)}
                disabled={!filterKelurahanId}
              >
                <option value="">{filterKelurahanId ? 'Semua RT' : 'Pilih kelurahan terlebih dahulu'}</option>
                {filterRtOptions.map(r => <option key={r.id} value={r.id}>RT {r.name}</option>)}
              </select>
            </label>
            <label>Tanggal Awal
              <input type="date" value={filterStart} onChange={(e) => setFilterStart(e.target.value)} />
            </label>
            <label>Tanggal Akhir
              <input type="date" value={filterEnd} onChange={(e) => setFilterEnd(e.target.value)} min={filterStart || undefined} />
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {pageEntries.length > 0 ? `${pageStartIndex + 1}–${pageStartIndex + pageEntries.length} ` : ''}dari {filteredEntries.length} data hasil filter{filteredEntries.length !== entries.length ? ` (total ${entries.length} data)` : ''}{totalPages > 1 ? ` · Halaman ${safePage} dari ${totalPages}` : ''}
                {searchKeyword.trim() && <span style={{ color: '#b45309', fontWeight: 700 }}> · pencarian mengabaikan rentang tanggal</span>}
              </span>
              <button 
                className="secondary" 
                type="button"
                onClick={() => {
                  setSearchKeyword('')
                  setFilterKelurahanId(scopeByProfile ? (profile?.kelurahanId ?? '') : '')
                  setFilterRwId(scopeByProfile ? (profile?.rwId ?? '') : '')
                  setFilterRtId('')
                  setFilterStart('')
                  setFilterEnd('')
                }}
              >
                Reset Filter
              </button>
            </div>
            {totalPages > 1 && (
              <div className="filter-pager" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="secondary" type="button" disabled={safePage <= 1} onClick={() => setTablePage(safePage - 1)}>← Sebelumnya</button>
                <span style={{ color: 'var(--muted)' }}>Halaman {safePage} dari {totalPages} (per halaman {ENTRY_PAGE_SIZE} baris)</span>
                <button className="secondary" type="button" disabled={safePage >= totalPages} onClick={() => setTablePage(safePage + 1)}>Berikutnya →</button>
              </div>
            )}
            {notice && (
              <div
                className={notice.kind === 'warn' ? 'notice notice-warn' : 'notice notice-info'}
                style={{ gridColumn: '1 / -1' }}
                role="status"
              >
                {notice.text}
              </div>
            )}
            <div className="filter-bulk--compact" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', background: selectedEntryIds.length > 0 ? '#eff6ff' : 'transparent', border: selectedEntryIds.length > 0 ? '1px solid #bfdbfe' : '1px dashed var(--line)' }}>
              <span style={{ fontWeight: 600, color: selectedEntryIds.length > 0 ? '#1d4ed8' : 'var(--muted)' }}>
                {selectedEntryIds.length === 0
                  ? `Centang 1 baris untuk Duplicate${canBulkDelete ? ' (beberapa baris untuk hapus massal)' : ''}`
                  : selectedEntryIds.length === 1
                    ? '1 baris dipilih — siap Duplicate'
                    : `${selectedEntryIds.length} baris dipilih (Duplicate butuh tepat 1)`}
              </span>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button className="secondary" type="button" disabled={bulkDeleting || selectedEntryIds.length === 0} onClick={() => { setSelectedEntryIds([]); setBulkConfirmOpen(false); setBulkConfirmText(''); setNotice(null) }}>Bersihkan Pilihan</button>
                <button
                  className="primary"
                  type="button"
                  disabled={duplicating}
                  onClick={() => void duplicateSelectedEntry()}
                >
                  {duplicating ? 'Membuka form…' : `Duplicate (${selectedEntryIds.length})`}
                </button>
                {canBulkDelete && (
                  <button
                    className="secondary"
                    type="button"
                    disabled={bulkDeleting || selectedEntryIds.length === 0}
                    onClick={() => void deleteSelectedEntries()}
                    style={{ color: '#b91c1c', borderColor: '#fca5a5', fontWeight: 700 }}
                  >
                    {bulkDeleting ? 'Menghapus…' : `Hapus Terpilih (${selectedEntryIds.length})`}
                  </button>
                )}
              </div>
            </div>
            {canBulkDelete && bulkConfirmOpen && selectedEntryIds.length > 0 && (
              <div style={{ gridColumn: '1 / -1', border: '2px solid #dc2626', background: '#fff', borderRadius: '8px', padding: '14px', display: 'grid', gap: '10px' }}>
                <strong style={{ color: '#b91c1c' }}>Konfirmasi hapus {selectedEntryIds.length} entry</strong>
                <span style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.5 }}>
                  Seluruh kartu keluarga dan jawaban kuesioner pada entry terpilih ikut terhapus dan <strong>tidak bisa dibatalkan</strong>.
                  Ketik <strong>HAPUS</strong> (huruf kapital) pada kolom di bawah untuk melanjutkan.
                </span>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={bulkConfirmText}
                    onChange={(e) => setBulkConfirmText(e.target.value)}
                    placeholder="Ketik HAPUS"
                    autoFocus
                    style={{ flex: '1 1 180px', minWidth: '160px', maxWidth: '260px', padding: '10px 12px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '14px' }}
                  />
                  <button className="secondary" type="button" disabled={bulkDeleting} onClick={() => { setBulkConfirmOpen(false); setBulkConfirmText('') }}>Batal</button>
                  <button
                    className="secondary"
                    type="button"
                    disabled={bulkDeleting || bulkConfirmText.trim().toUpperCase() !== 'HAPUS'}
                    onClick={() => void deleteSelectedEntries()}
                    style={{ color: bulkConfirmText.trim().toUpperCase() === 'HAPUS' ? '#fff' : 'var(--muted)', background: bulkConfirmText.trim().toUpperCase() === 'HAPUS' ? '#dc2626' : '#fff', borderColor: '#dc2626', fontWeight: 700 }}
                  >
                    {bulkDeleting ? 'Menghapus…' : 'Ya, Hapus Sekarang'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="data-table-container">
          <table className="data-table entry-results-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}>
                  <input
                    type="checkbox"
                    checked={pageAllSelected}
                    onChange={() => toggleSelectPage()}
                    aria-label="Pilih semua baris di halaman ini"
                  />
                </th>
                <th style={{ width: '50px' }}>No</th>
                <th>Nomor Entry</th>
                <th>Tanggal</th>
                <th>Nama Penginput</th>
                <th>Lokasi</th>
                <th>KK Pertama</th>
                <th>Kepala Keluarga</th>
                <th>Total KK</th>
                <th>Total Jiwa</th>
                <th>Jiwa Menetap</th>
                <th>Total Jamban</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.length === 0 && (
                <tr><td colSpan={13} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada data yang cocok dengan pencarian/filter yang aktif. Ubah kata kunci atau rentang tanggal, atau klik Reset Filter.</td></tr>
              )}
              {pageEntries.map((entry, index) => {
                const kelName = kelurahan.find(k => k.id === entry.kelurahanId)?.name || '-'
                const rwName = entry.rwId ? rw.find(r => r.id === entry.rwId)?.name : undefined
                const rtName = entry.rtId ? rt.find(r => r.id === entry.rtId)?.name : undefined
                const firstKk = entry.familyCards[0]
                const totalJamban = entry.familyCards.reduce((sum, fc) => sum + (fc.jambanCount || 0), 0)
                const extraKkCount = entry.familyCards.length - 1
                const isExpanded = expandedEntryId === entry.id
                const rowLogs = logsForEntry(entry.id)
                const rowUpdated = rowLogs.length > 0
                // Aksen warna di sisi kiri baris agar terlihat sekilas mana yang pernah diupdate.
                const updateBorderLeft = rowUpdated ? '3px solid #e07b39' : '3px solid transparent'

                return (
                  <Fragment key={entry.id}>
                  <tr>
                    <td style={{ textAlign: 'center', borderLeft: updateBorderLeft }}>
                      <input
                        type="checkbox"
                        checked={selectedSet.has(entry.id)}
                        onChange={() => toggleSelectEntry(entry.id)}
                        aria-label={`Pilih entry ${entry.entryNumber}`}
                      />
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{pageStartIndex + index + 1}</td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{entry.entryNumber || '-'}</td>
                    <td>{entry.entryDate}</td>
                    <td style={{ fontWeight: 500 }}>{officerName(entry.officerId)}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{kelName}</div>
                      <small style={{ color: 'var(--muted)' }}>
                        {rwName && `RW ${rwName}`} {rtName && `RT ${rtName}`}
                      </small>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ fontWeight: 600 }}>{firstKk?.kkNumber || '-'}</div>
                      {extraKkCount > 0 && (
                        <button className="text-button" onClick={() => setExpandedEntryId(isExpanded ? null : entry.id)} type="button" style={{ marginTop: '4px' }}>
                          {isExpanded ? 'Sembunyikan' : `+${extraKkCount} KK lainnya`}
                        </button>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{firstKk?.kepalaKeluarga || '-'}</div>
                      {firstKk?.nikKepalaKeluarga && (
                        <small style={{ color: 'var(--muted)', fontSize: '11px' }}>
                          NIK: {firstKk.nikKepalaKeluarga}
                        </small>
                      )}
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{entry.familyCards.length}</td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{entry.familyCards.reduce((sum, fc) => sum + (fc.totalJiwa || 0), 0)}</td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{entry.familyCards.reduce((sum, fc) => sum + (fc.jiwaMenetap || 0), 0)}</td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{totalJamban}</td>
                    <td>
                      <div className="entry-actions">
                        {rowUpdated && (
                          <button
                            className="text-button btn-update"
                            onClick={() => setUpdateLogEntry(entry)}
                            type="button"
                            title={`Baris ini pernah diperbarui ${rowLogs.length}× — klik untuk melihat detail perubahannya`}
                          >
                            ● {rowLogs.length} update
                          </button>
                        )}
                        <button className="text-button btn-detail" onClick={() => void openDetail(entry)} type="button">Detail</button>
                        <button className="text-button btn-edit" onClick={() => openForm(entry)} type="button">Edit</button>
                        <button className="text-button btn-delete" onClick={() => deleteEntry(entry)} type="button">Hapus</button>
                      </div>
                    </td>
                  </tr>
                  {isExpanded && extraKkCount > 0 && (
                    <tr className="sub-kk-row">
                      <td colSpan={13}>
                        <div className="sub-kk-list">
                          {entry.familyCards.map((fc, fcIndex) => (
                            <div className="sub-kk-item" key={fc.id || `${entry.id}-kk-${fcIndex}`}>
                              <strong>{fcIndex + 1}. {fc.kkNumber || '-'}</strong>
                              <span>{fc.kepalaKeluarga || '-'}{fc.nikKepalaKeluarga ? ` · NIK: ${fc.nikKepalaKeluarga}` : ''}</span>
                              <span>{fc.totalJiwa || 0} jiwa · {fc.jiwaMenetap || 0} menetap · {fc.jambanCount || 0} jamban</span>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '16px', flexWrap: 'wrap', borderTop: '1px solid var(--line)' }}>
              <button className="secondary" type="button" disabled={safePage <= 1} onClick={() => { setTablePage(safePage - 1); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>← Sebelumnya</button>
              <span style={{ fontSize: '13px', color: 'var(--muted)' }}>Halaman {safePage} dari {totalPages}</span>
              <button className="secondary" type="button" disabled={safePage >= totalPages} onClick={() => { setTablePage(safePage + 1); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Berikutnya →</button>
            </div>
          )}
        </div>
      </>
    )}
      {viewEntry && (() => {
        const kelName = kelurahan.find(k => k.id === viewEntry.kelurahanId)?.name || '-'
        const rwName = viewEntry.rwId ? rw.find(r => r.id === viewEntry.rwId)?.name : undefined
        const rtName = viewEntry.rtId ? rt.find(r => r.id === viewEntry.rtId)?.name : undefined
        const pillarLabel = (pillar: string) => ({
          jamban: 'Jamban',
          sampah: 'Sampah',
          air_limbah: 'Air Limbah',
          sampah_rumah_tangga: 'Sampah Rumah Tangga',
          jentik: 'Jentik',
          pjk: 'Perilaku Hidup Bersih & Sehat (PJK)',
        } as Record<string, string>)[pillar] || pillar.replace(/_/g, ' ')
        return (
        <div className="modal-overlay" onClick={() => setViewEntry(null)} role="presentation">
          <div
            className="modal-content"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: '860px', width: '96%', margin: '40px auto', background: 'var(--paper)', borderRadius: '14px', padding: '22px 24px', maxHeight: '86vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div>
                <p className="eyebrow" style={{ margin: 0 }}>DETAIL DATA (VIEW ONLY)</p>
                <h3 style={{ margin: '4px 0 4px' }}>Entry #{viewEntry.entryNumber || '-'} — {viewEntry.entryDate}</h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>
                  Penginput: <strong>{officerName(viewEntry.officerId)}</strong> · Lokasi: {kelName}{rwName ? ` / RW ${rwName}` : ''}{rtName ? ` / RT ${rtName}` : ''}
                </p>
              </div>
              <button className="secondary" onClick={() => setViewEntry(null)} type="button">Tutup</button>
            </div>

            {viewEntry.familyCards.map((fc, idx) => {
              const responses = viewEntry.questionnaireResponses.filter(r => r.familyCardId === fc.id)
              const byPillar = responses.reduce<Record<string, QuestionnaireResponse[]>>((acc, r) => {
                (acc[r.pillar] = acc[r.pillar] || []).push(r)
                return acc
              }, {})
              const pillarKeys = Object.keys(byPillar)
              return (
                <div key={fc.id || idx} style={{ border: '1px solid var(--line)', borderRadius: '10px', padding: '14px', marginBottom: '12px', background: '#fff' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                    <strong>KK {idx + 1}: {fc.kkNumber || '-'}</strong>
                    <span style={{ fontSize: '12px', color: 'var(--muted)' }}>{fc.totalJiwa || 0} jiwa · {fc.jiwaMenetap || 0} menetap · {fc.jambanCount || 0} jamban</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px 14px', fontSize: '13px', marginBottom: pillarKeys.length ? '12px' : 0 }}>
                    <div><span style={{ color: 'var(--muted)' }}>Kepala Keluarga</span><div style={{ fontWeight: 600 }}>{fc.kepalaKeluarga || '-'}</div></div>
                    <div><span style={{ color: 'var(--muted)' }}>NIK Kepala Keluarga</span><div style={{ fontWeight: 600 }}>{fc.nikKepalaKeluarga || '-'}</div></div>
                    <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--muted)' }}>Alamat</span><div>{fc.address || '-'}</div></div>
                  </div>
                  {pillarKeys.length > 0 && (
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {pillarKeys.map(pillar => (
                        <div key={pillar}>
                          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '.3px' }}>{pillarLabel(pillar)}</div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '4px 12px' }}>
                            {byPillar[pillar].map(r => {
                              const qText = (questionnaireData[pillar] || []).find(q => q.code === r.questionCode)?.text || r.questionCode
                              return (
                              <div key={r.id || r.questionCode} style={{ fontSize: '12px', display: 'flex', justifyContent: 'space-between', gap: '8px', padding: '4px 0', borderBottom: '1px dashed #edf2f7' }}>
                                <span style={{ color: 'var(--text)' }}>{qText}</span>
                                <span style={{ fontWeight: 700, color: r.answer ? '#15803d' : '#b91c1c', flex: '0 0 auto' }}>{r.answer ? 'Ya' : 'Tidak'}</span>
                              </div>
                              )
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {pillarKeys.length === 0 && <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted)' }}>Tidak ada data kuesioner untuk KK ini.</p>}
                </div>
              )
            })}
          </div>
        </div>
        )
      })()}

      {updateLogEntry && (
        <div className="modal-overlay" onClick={() => setUpdateLogEntry(null)} role="presentation">
          <div
            className="modal-content"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            style={{
              maxWidth: '640px', width: '94%', margin: '60px auto 40px',
              background: 'var(--paper)', borderRadius: '14px', padding: '22px 24px',
              maxHeight: '82vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: '0 0 4px' }}>Riwayat Update — Entry #{updateLogEntry.entryNumber || '-'}</h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>
                  {logsForEntry(updateLogEntry.id).length} perubahan tercatat untuk baris ini, terbaru di atas.
                </p>
              </div>
              <button className="text-button" onClick={() => setUpdateLogEntry(null)} type="button">Tutup</button>
            </div>
            <div style={{ marginTop: '14px' }}>
              {logsForEntry(updateLogEntry.id).map((log) => (
                <div
                  key={log.id}
                  style={{
                    border: '1px solid var(--line)', borderLeft: '4px solid #e07b39',
                    borderRadius: '10px', padding: '12px 14px', marginBottom: '10px',
                    background: 'rgba(224, 123, 57, 0.05)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '13px', color: '#b45309' }}>{logSourceLabel(log)}</strong>
                    <span style={{ fontSize: '13px', color: 'var(--muted)' }}>{logTimeText(log.createdAt)}</span>
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--muted)', marginTop: '2px' }}>
                    Oleh: {logActorName(log)}
                  </div>
                  <ul style={{ margin: '8px 0 0', paddingLeft: '18px' }}>
                    {Object.entries(log.changed).map(([field, change]) => (
                      <li key={field} style={{ fontSize: '13px', marginBottom: '3px' }}>
                        <strong>{ENTRY_UPDATE_FIELD_LABELS[field] || field}:</strong>{' '}
                        <span style={{ color: '#b91c1c' }}>{formatLogValue(field, change?.old)}</span>
                        {' → '}
                        <span style={{ color: '#15803d' }}>{formatLogValue(field, change?.new)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '10px' }}>
              Riwayat mulai dicatat sejak fitur ini diaktifkan; perubahan yang terjadi sebelumnya tidak ditampilkan.
            </p>
          </div>
        </div>
      )}
  </section>
}

function ProfilePage() {
  const [pkmInfo, setPkmInfo] = useState<PKMInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  
  const [formData, setFormData] = useState({
    namaPkm: '',
    alamatPkm: '',
    noTelepon: '',
    penanggungJawab: '',
    website: '',
    instagram: '',
    facebook: '',
    twitter: '',
  })

  async function loadPKMInfo() {
    if (!supabase) {
      console.error('Supabase client not available for PKM info')
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      console.log('Loading PKM info from database...')
      const { data, error: loadError } = await supabase.from('pkm_info').select('*').limit(1).maybeSingle()
      console.log('Load PKM info result:', { data, error: loadError?.message })
      
      if (loadError) {
        console.error('Error loading PKM info:', loadError)
        setLoading(false)
        return
      }
      
      if (!data) {
        console.log('Data PKM belum ada, memakai nilai default')
        setLoading(false)
        return
      }
      
      const info = mapPKMInfoRow(data as PKMInfoRow)
      setPkmInfo(info)
      setFormData({
        namaPkm: info.namaPkm,
        alamatPkm: info.alamatPkm,
        noTelepon: info.noTelepon,
        penanggungJawab: info.penanggungJawab,
        website: info.website || '',
        instagram: info.instagram || '',
        facebook: info.facebook || '',
        twitter: info.twitter || '',
      })
      setLogoPreview(info.logoUrl || null)
      console.log('PKM info loaded successfully')
    } catch (err) {
      console.error('Unexpected error in loadPKMInfo:', err)
      setError(`Terjadi kesalahan: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadPKMInfo() }, [])

  function handleLogoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) {
      setLogoFile(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setLogoPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  async function uploadLogo(file: File): Promise<string | null> {
    if (!supabase) return null
    
    const fileExt = file.name.split('.').pop()
    const fileName = `${Date.now()}.${fileExt}`
    const filePath = `pkm-logos/${fileName}`

    const { error: uploadError } = await supabase.storage
      .from('pkm-logos')
      .upload(filePath, file)

    if (uploadError) {
      console.error('Logo upload error:', uploadError)
      return null
    }

    const { data: { publicUrl } } = supabase.storage
      .from('pkm-logos')
      .getPublicUrl(filePath)

    return publicUrl
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    
    setSubmitting(true)
    setError('')
    setSuccess(false)

    try {
      let logoUrl = pkmInfo?.logoUrl
      let logoStoragePath = pkmInfo?.logoStoragePath

      // Upload new logo if provided
      if (logoFile) {
        const uploadedUrl = await uploadLogo(logoFile)
        if (uploadedUrl) {
          logoUrl = uploadedUrl
          logoStoragePath = `pkm-logos/${Date.now()}.${logoFile.name.split('.').pop()}`
        }
      }

      const payload = {
        nama_pkm: formData.namaPkm,
        alamat_pkm: formData.alamatPkm,
        no_telepon: formData.noTelepon,
        penanggung_jawab: formData.penanggungJawab,
        website: formData.website || null,
        instagram: formData.instagram || null,
        facebook: formData.facebook || null,
        twitter: formData.twitter || null,
        logo_url: logoUrl,
        logo_storage_path: logoStoragePath,
      }

      if (pkmInfo) {
        const { error: updateError } = await supabase.from('pkm_info').update(payload).eq('id', pkmInfo.id)
        if (updateError) throw updateError
      } else {
        const { error: insertError } = await supabase.from('pkm_info').insert(payload)
        if (insertError) throw insertError
      }

      setSuccess(true)
      setLogoFile(null)
      void loadPKMInfo()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan profil PKM')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <main className="auth-shell"><p className="auth-loading">Memuat profil PKM…</p></main>

  return <section className="master-page">
    <div className="page-heading">
      <div>
        <p className="eyebrow">PROFIL PKM</p>
        <h1>Informasi PKM</h1>
        <p>Kelola informasi PKM dan logo untuk tampilan aplikasi dan laporan.</p>
      </div>
    </div>

    <div className="form-actions" style={{ marginBottom: '16px' }}>
      <button className="secondary" onClick={() => window.location.reload()} type="button">Kembali</button>
    </div>

    {success && <div className="saved-note" style={{ background: '#dcfce7', color: '#166534', border: '1px solid #bbf7d0' }}>Profil PKM berhasil diperbarui!</div>}
    {error && <div className="error-message">{error}</div>}

    <div className="form-section" style={{ maxWidth: '800px' }}>
      <form onSubmit={handleSubmit}>
        <div className="filter-grid cols-2" style={{ marginTop: '24px' }}>
          <label className="wide">Logo PKM
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '8px' }}>
              {logoPreview && (
                <img 
                  src={logoPreview} 
                  alt="Logo PKM" 
                  style={{ width: '100px', height: '100px', objectFit: 'contain', border: '1px solid var(--line)', borderRadius: '8px' }}
                />
              )}
              <input 
                type="file" 
                accept="image/*" 
                onChange={handleLogoChange}
                style={{ flex: 1 }}
              />
            </div>
          </label>
          
          <label>Nama PKM
            <input
              value={formData.namaPkm}
              onChange={(e) => setFormData({ ...formData, namaPkm: e.target.value })}
              required
            />
          </label>
          
          <label className="wide">Alamat PKM
            <textarea
              value={formData.alamatPkm}
              onChange={(e) => setFormData({ ...formData, alamatPkm: e.target.value })}
              rows={3}
              required
            />
          </label>
          
          <label>No. Telepon
            <input
              value={formData.noTelepon}
              onChange={(e) => setFormData({ ...formData, noTelepon: e.target.value })}
              required
              inputMode="tel"
            />
          </label>
          
          <label>Penanggung Jawab/Kesling
            <input
              value={formData.penanggungJawab}
              onChange={(e) => setFormData({ ...formData, penanggungJawab: e.target.value })}
              required
            />
          </label>
          
          <label>Website
            <input
              type="url"
              value={formData.website}
              onChange={(e) => setFormData({ ...formData, website: e.target.value })}
              placeholder="https://"
            />
          </label>
          
          <label>Instagram
            <input
              value={formData.instagram}
              onChange={(e) => setFormData({ ...formData, instagram: e.target.value })}
              placeholder="@username"
            />
          </label>
          
          <label>Facebook
            <input
              value={formData.facebook}
              onChange={(e) => setFormData({ ...formData, facebook: e.target.value })}
              placeholder="Page name"
            />
          </label>
          
          <label>Twitter
            <input
              value={formData.twitter}
              onChange={(e) => setFormData({ ...formData, twitter: e.target.value })}
              placeholder="@username"
            />
          </label>
        </div>

        <div className="form-actions" style={{ marginTop: '24px' }}>
          <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
        </div>
      </form>
    </div>
  </section>
}

function LokasiPage({ kelurahan, rw, rt, locations, reloadLocations }: { kelurahan: Region[]; rw: Region[]; rt: Region[]; locations: Location[]; reloadLocations: () => Promise<void> }) {
  const [loading, setLoading] = useState(() => locations.length === 0)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Location | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [selectedKelurahanId, setSelectedKelurahanId] = useState('')
  const [selectedRwId, setSelectedRwId] = useState('')
  const [selectedRtId, setSelectedRtId] = useState('')
  // Fitur pencarian
  const [filterKelurahanId, setFilterKelurahanId] = useState('')
  const [searchKeyword, setSearchKeyword] = useState('')
  
  useEffect(() => {
    let active = true
    async function refresh() {
      setLoading(true)
      try {
        await reloadLocations()
      } catch (err) {
        console.error('Unexpected error reloading locations:', err)
        setError(`Terjadi kesalahan: ${err instanceof Error ? err.message : 'Unknown error'}`)
      } finally {
        if (active) setLoading(false)
      }
    }
    void refresh()
    return () => { active = false }
  }, [reloadLocations])

  function openForm(location?: Location) {
    setEditing(location ?? null)
    setError('')
    if (location) {
      setSelectedKelurahanId(location.kelurahanId ?? '')
      setSelectedRwId(location.rwId ?? '')
      setSelectedRtId(location.rtId ?? '')
    } else {
      const defaultKelurahanId = kelurahan[0]?.id ?? ''
      const defaultRwId = rw.find((item) => item.kelurahanId === defaultKelurahanId)?.id ?? ''
      const defaultRtId = rt.find((item) => item.rwId === defaultRwId)?.id ?? ''
      setSelectedKelurahanId(defaultKelurahanId)
      setSelectedRwId(defaultRwId)
      setSelectedRtId(defaultRtId)
    }
    setFormOpen(true)
  }

  // Auto-load default kelurahan/rw/rt untuk form baru (tanpa perlu refresh manual)
  useEffect(() => {
    if (!formOpen) return
    if (editing) return
    if (selectedKelurahanId) return
    const defaultKelurahanId = kelurahan[0]?.id
    if (!defaultKelurahanId) return
    const defaultRwId = rw.find((item) => item.kelurahanId === defaultKelurahanId)?.id ?? ''
    const defaultRtId = rt.find((item) => item.rwId === defaultRwId)?.id ?? ''
    setSelectedKelurahanId(defaultKelurahanId)
    setSelectedRwId(defaultRwId)
    setSelectedRtId(defaultRtId)
  }, [formOpen, editing, selectedKelurahanId, kelurahan, rw, rt])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const data = new FormData(event.currentTarget)
    
    setSubmitting(true)
    setError('')

    try {
      const payload = {
        name: String(data.get('name') ?? '').trim(),
        code: String(data.get('code') ?? '').trim() || null,
        address: String(data.get('address') ?? '').trim() || null,
        kelurahan_id: selectedKelurahanId || null,
        rw_id: selectedRwId || null,
        rt_id: selectedRtId || null,
        latitude: data.get('latitude') ? parseFloat(String(data.get('latitude'))) : null,
        longitude: data.get('longitude') ? parseFloat(String(data.get('longitude'))) : null,
        description: String(data.get('description') ?? '').trim() || null,
      }

      if (editing) {
        const { error: updateError } = await supabase.from('locations').update(payload).eq('id', editing.id)
        if (updateError) throw updateError
      } else {
        const { error: insertError } = await supabase.from('locations').insert(payload)
        if (insertError) throw insertError
      }

      setFormOpen(false)
      await reloadLocations()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan lokasi')
    } finally {
      setSubmitting(false)
    }
  }

  async function remove(location: Location) {
    if (!window.confirm(`Hapus lokasi ${location.name}?`)) return
    if (!supabase) return

    const { error } = await supabase.from('locations').delete().eq('id', location.id)
    if (error) {
      window.alert(`Gagal menghapus lokasi: ${error.message}`)
      return
    }
    await reloadLocations()
  }

  const rwOptions = rw.filter((item) => item.kelurahanId === selectedKelurahanId)
  const rtOptions = rt.filter((item) => item.rwId === selectedRwId)

  // Logika filter lokasi
  const filteredLocations = locations.filter((location) => {
    // Filter berdasarkan kelurahan jika dipilih
    if (filterKelurahanId && location.kelurahanId !== filterKelurahanId) {
      return false
    }
    
    // Filter berdasarkan keyword pencarian jika ada
    if (searchKeyword.trim()) {
      const keyword = searchKeyword.toLowerCase()
      const locationName = (location.name || '').toLowerCase()
      const locationCode = (location.code || '').toLowerCase()
      const locationAddress = (location.address || '').toLowerCase()
      const kelurahanName = (kelurahan.find(k => k.id === location.kelurahanId)?.name || '').toLowerCase()
      
      // Cek apakah keyword ditemukan di salah satu field
      return locationName.includes(keyword) || 
             locationCode.includes(keyword) || 
             locationAddress.includes(keyword) || 
             kelurahanName.includes(keyword)
    }
    
    return true
  })

  function exportExcel() {
    if (filteredLocations.length === 0) {
      window.alert('Tidak ada data lokasi untuk diexport.')
      return
    }
    const header = ['No', 'Nama Lokasi', 'Kode', 'Alamat', 'Wilayah', 'Koordinat']
    const rows = filteredLocations.map((location, index) => {
      const wilayah =
        `${kelurahan.find((k) => k.id === location.kelurahanId)?.name || '-'}` +
        `${location.rwId ? ` · RW ${rw.find((r) => r.id === location.rwId)?.name || '-'}` : ''}` +
        `${location.rtId ? ` · RT ${rt.find((r) => r.id === location.rtId)?.name || '-'}` : ''}`
      const koordinat =
        location.latitude && location.longitude
          ? `${location.latitude}, ${location.longitude}`
          : '-'
      return [
        index + 1,
        location.name,
        location.code || '-',
        location.address || '-',
        wilayah,
        koordinat,
      ]
    })
    const today = new Date().toISOString().slice(0, 10)
    exportToExcel({
      fileName: `lokasi_${today}.xlsx`,
      sheetName: 'Lokasi',
      header,
      rows,
    })
  }

  return <section className="master-page">
    <div className="page-heading">
      <div><p className="eyebrow">DATA MASTER</p><h1>Data Lokasi</h1><p>Kelola lokasi untuk pemeriksaan air dan udara.</p></div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <button className="secondary" onClick={exportExcel} type="button">Export Excel</button>
        <button className="primary" onClick={() => openForm()} type="button">+ Tambah Lokasi</button>
      </div>
    </div>

    {!formOpen && (
      <div className="region-form" style={{ padding: '16px', marginBottom: '18px' }}>
        <div className="region-form-fields" style={{ marginTop: 0, gap: '16px' }}>
          <label>
            Filter Kelurahan
            <select 
              value={filterKelurahanId} 
              onChange={(e) => setFilterKelurahanId(e.target.value)}
              style={{ width: '100%', marginTop: '4px', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: '6px' }}
            >
              <option value="">Semua Kelurahan</option>
              {kelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>
            Pencarian
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="Cari nama, kode, atau alamat lokasi..."
              style={{ width: '100%', marginTop: '4px', padding: '8px 12px', border: '1px solid var(--border)', borderRadius: '6px' }}
            />
          </label>
        </div>
        <div style={{ marginTop: '12px', fontSize: '0.875rem', color: 'var(--muted)' }}>
          Menampilkan {filteredLocations.length} dari {locations.length} lokasi
        </div>
      </div>
    )}

    {formOpen && <form className="entry-form" onSubmit={save}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">DATA MASTER</p>
          <h1>{editing ? 'Edit' : 'Tambah'} Lokasi</h1>
          <p>Lengkapi data lokasi untuk pemeriksaan air dan udara.</p>
        </div>
      </div>
      {error && <div className="error-message">{error}</div>}

      <section className="form-section">
        <h2>Informasi Dasar</h2>
        <div className="form-grid">
          <label>Nama Lokasi *
            <input defaultValue={editing?.name} name="name" placeholder="Masukkan nama lokasi" required />
          </label>
          <label>Kode Lokasi
            <input defaultValue={editing?.code} name="code" placeholder="Kode unik lokasi (opsional)" />
          </label>
        </div>
      </section>

      <section className="form-section">
        <h2>Alamat</h2>
        <div className="form-grid">
          <label className="wide">Alamat Lengkap
            <textarea defaultValue={editing?.address} name="address" rows={2} placeholder="Masukkan alamat lengkap lokasi" />
          </label>
        </div>
      </section>

      <section className="form-section">
        <h2>Wilayah</h2>
        <div className="form-grid">
          <label>Kelurahan *
            <select name="kelurahanId" onChange={(event) => { setSelectedKelurahanId(event.target.value); setSelectedRwId(''); setSelectedRtId('') }} value={selectedKelurahanId} required>
              <option value="">Pilih kelurahan</option>
              {kelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>RW *
            <select disabled={!selectedKelurahanId} name="rwId" onChange={(event) => setSelectedRwId(event.target.value)} value={selectedRwId} required>
              <option value="">Pilih RW</option>
              {rwOptions.map((item) => <option key={item.id} value={item.id}>RW {item.name}</option>)}
            </select>
          </label>
          <label>RT *
            <select disabled={!selectedRwId} name="rtId" onChange={(event) => setSelectedRtId(event.target.value)} value={selectedRtId} required>
              <option value="">Pilih RT</option>
              {rtOptions.map((item) => <option key={item.id} value={item.id}>RT {item.name}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="form-section">
        <h2>Koordinat GPS</h2>
        <div className="form-grid">
          <label>Latitude
            <input type="number" step="any" defaultValue={editing?.latitude} name="latitude" placeholder="-6.917464" />
          </label>
          <label>Longitude
            <input type="number" step="any" defaultValue={editing?.longitude} name="longitude" placeholder="107.619123" />
          </label>
        </div>
        <small style={{ display: 'block', marginTop: '8px', color: 'var(--muted)' }}>
          Koordinat opsional. Gunakan format desimal (contoh: -6.917464, 107.619123)
        </small>
      </section>

      <section className="form-section">
        <h2>Deskripsi</h2>
        <div className="form-grid">
          <label className="wide">Deskripsi Lokasi
            <textarea defaultValue={editing?.description} name="description" rows={3} placeholder="Deskripsi tambahan tentang lokasi (opsional)" />
          </label>
        </div>
      </section>

      <div className="form-actions">
        <button className="secondary" onClick={() => setFormOpen(false)} type="button">Kembali</button>
        <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan...' : 'Simpan'}</button>
      </div>
    </form>}

    <div className="region-list">
      {loading ? <div className="empty-state"><span>♙</span><h2>Memuat data lokasi…</h2></div> : filteredLocations.length === 0 ? <div className="empty-state"><span>♙</span><h2>{locations.length === 0 ? 'Belum ada lokasi' : 'Tidak ada lokasi yang cocok dengan filter'}</h2><p>{locations.length === 0 ? 'Tambahkan lokasi untuk mulai melakukan pemeriksaan.' : 'Coba ubah filter atau kata kunci pencarian.'}</p></div> : (
        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>No</th>
                <th>Nama Lokasi</th>
                <th>Kode</th>
                <th>Alamat</th>
                <th>Wilayah</th>
                <th>Koordinat</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredLocations.map((location, index) => (
                <tr key={location.id}>
                  <td>{index + 1}</td>
                  <td><strong>{location.name}</strong></td>
                  <td>{location.code || '-'}</td>
                  <td>{location.address || '-'}</td>
                  <td>
                    {kelurahan.find(k => k.id === location.kelurahanId)?.name || '-'}
                    {location.rwId && ` · RW ${rw.find(r => r.id === location.rwId)?.name || '-'}`}
                    {location.rtId && ` · RT ${rt.find(r => r.id === location.rtId)?.name || '-'}`}
                  </td>
                  <td>
                    {location.latitude && location.longitude 
                      ? `${location.latitude}, ${location.longitude}` 
                      : '-'}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="edit-button btn-edit" onClick={() => openForm(location)} type="button">Edit</button>
                      <button className="delete-button btn-delete" onClick={() => remove(location)} type="button">Hapus</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  </section>
}

function LocationSearchSelect({ locations, value, onChange, inputId }: { locations: Location[]; value: string; onChange: (id: string) => void; inputId: string }) {
  const selected = locations.find((loc) => loc.id === value)
  const [query, setQuery] = useState(selected?.name ?? '')
  // Sinkronkan teks input hanya saat nilai berubah DARI LUAR.
  const lastValue = useRef(value)
  useEffect(() => {
    if (lastValue.current === value) return
    lastValue.current = value
    setQuery(selected?.name ?? '')
  }, [value, selected?.name])
  return (
    <>
      <input
        autoComplete="off"
        list={inputId}
        onChange={(e) => {
          const text = e.target.value
          setQuery(text)
          // Cocokkan persis → pilih id; kalau tidak cocok, kosongkan id.
          const match = locations.find((loc) => loc.name.toLowerCase() === text.trim().toLowerCase())
          const nextId = match ? match.id : ''
          lastValue.current = nextId
          if (nextId !== value) onChange(nextId)
        }}
        placeholder="Ketik untuk mencari lokasi…"
        required={!value}
        type="text"
        value={query}
      />
      <datalist id={inputId}>
        {locations.map((loc) => (
          <option key={loc.id} value={loc.name} />
        ))}
      </datalist>
    </>
  )
}

function UjiAirPage({ profile, locations, kelurahan, waterTests, setWaterTests }: { 
  profile: UserProfile | null; 
  locations: Location[]; 
  kelurahan: Region[];
  waterTests: WaterQualityTest[];
  setWaterTests: (tests: WaterQualityTest[]) => void;
}) {
  const tests = waterTests
  const setTests = setWaterTests
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  // State untuk filter lokasi
  const [filterKelurahanId, setFilterKelurahanId] = useState('')
  const [filterStart, setFilterStart] = useState(defaultFilterStart)
  const [filterEnd, setFilterEnd] = useState(defaultFilterEnd)
  const [searchQuery, setSearchQuery] = useState('')
  
  // Filter tests berdasarkan filter yang dipilih
  const filteredTests = tests.filter(test => {
    if (filterKelurahanId) {
      const location = locations.find(loc => loc.id === test.locationId)
      if (location?.kelurahanId !== filterKelurahanId) return false
    }
    // Pencarian bebas: saat kata kunci diisi, rentang tanggal DIABAIKAN.
    const hasKeyword = searchQuery.trim().length > 0
    if (!hasKeyword && !inISODateRange(test.testDate, filterStart, filterEnd)) return false
    if (hasKeyword) {
      const query = searchQuery.toLowerCase()
      const info = getLocationInfo(test.locationId)
      if (!info.name.toLowerCase().includes(query) && !info.kelurahanName.toLowerCase().includes(query) && !test.testDate.toLowerCase().includes(query)) return false
    }
    return true
  })
  const [editing, setEditing] = useState<WaterQualityTest | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [formData, setFormData] = useState({
    locationId: '',
    testDate: new Date().toISOString().split('T')[0],
    waterTemperatureValue: '',
    waterTemperatureUnit: 'C' as 'K' | 'C' | 'F' | 'R',
    airTemperatureValue: '',
    airTemperatureUnit: 'C' as 'K' | 'C' | 'F' | 'R',
    tdsValue: '',
    turbidityValue: '',
    colorValue: '',
    odorValue: '',
    phValue: '',
    nitriteValue: '',
    nitrateValue: '',
    chromiumValue: '',
    ironValue: '',
    manganeseValue: '',
    chlorineValue: '',
    fluorideValue: '',
    aluminumValue: '',
    eColiValue: '',
    coliformValue: '',
    notes: '',
  })

  const ujiAirEntryFields: Array<{ key: keyof typeof formData; label: string }> = [
    { key: 'airTemperatureValue', label: 'Suhu Udara' },
    { key: 'waterTemperatureValue', label: 'Suhu Air' },
    { key: 'tdsValue', label: 'TDS (mg/L)' },
    { key: 'turbidityValue', label: 'Kekeruhan (NTU)' },
    // Warna & Bau sengaja dikecualikan: kolom deskriptif bebas (mis. "Jernih",
    // "Tidak berbau"), bukan angka/simbol.
    { key: 'phValue', label: 'pH' },
    { key: 'nitrateValue', label: 'Nitrat (mg/L)' },
    { key: 'nitriteValue', label: 'Nitrit (mg/L)' },
    { key: 'chromiumValue', label: 'Chromium (mg/L)' },
    { key: 'ironValue', label: 'Besi (mg/L)' },
    { key: 'manganeseValue', label: 'Mangan (mg/L)' },
    { key: 'chlorineValue', label: 'Chlorine (mg/L)' },
    { key: 'fluorideValue', label: 'Fluorida (mg/L)' },
    { key: 'aluminumValue', label: 'Aluminium (mg/L)' },
    { key: 'eColiValue', label: 'E-coli (MPN/100ml)' },
    { key: 'coliformValue', label: 'Coliform (MPN/100ml)' },
  ]

  function setValidatedUjiValue(key: keyof typeof formData, rawValue: string) {
    // Hapus spasi agar input konsisten (dan lebih mudah tervalidasi).
    const next = rawValue.replace(/\s+/g, '')
    if (!isUjiAirValueValid(next, 'partial')) return
    setFormData((prev) => ({ ...prev, [key]: next }))
  }

  // Helper function to get location name and kelurahan
  function getLocationInfo(locationId: string) {
    const location = locations.find(l => l.id === locationId)
    if (!location) return { name: 'Lokasi tidak ditemukan', kelurahanName: '-' }
    const kelurahanData = kelurahan.find(k => k.id === location.kelurahanId)
    return { 
      name: location.name, 
      kelurahanName: kelurahanData?.name || '-' 
    }
  }

  function exportExcel() {
    if (filteredTests.length === 0) {
      window.alert('Tidak ada data uji air untuk diexport.')
      return
    }
    const header = [
      'Tanggal Uji',
      'Lokasi',
      'Suhu Udara',
      'Suhu Air',
      'TDS',
      'Kekeruhan',
      'Warna',
      'Bau',
      'pH',
      'Nitrat',
      'Nitrit',
      'Chromium',
      'Besi',
      'Mangan',
      'Chlorine',
      'Fluorida',
      'Aluminium',
      'E-coli',
      'Coliform',
      'Catatan',
    ]
    const rows = filteredTests.map((test) => {
      const info = getLocationInfo(test.locationId)
      const lokasiCell = info.kelurahanName ? `${info.name}\n${info.kelurahanName}` : info.name
      return [
        test.testDate,
        lokasiCell,
        formatWaterValue(test.airTemperatureValue, test.airTemperatureUnit),
        formatWaterValue(test.waterTemperatureValue, test.waterTemperatureUnit),
        formatWaterValue(test.tdsValue),
        formatWaterValue(test.turbidityValue),
        formatWaterValue(test.colorValue),
        formatWaterValue(test.odorValue),
        formatWaterValue(test.phValue),
        formatWaterValue(test.nitrateValue),
        formatWaterValue(test.nitriteValue),
        formatWaterValue(test.chromiumValue),
        formatWaterValue(test.ironValue),
        formatWaterValue(test.manganeseValue),
        formatWaterValue(test.chlorineValue),
        formatWaterValue(test.fluorideValue),
        formatWaterValue(test.aluminumValue),
        formatWaterValue(test.eColiValue),
        formatWaterValue(test.coliformValue),
        formatWaterValue(test.notes),
      ]
    })
    const today = new Date().toISOString().slice(0, 10)
    exportToExcel({
      fileName: `uji_air_${today}.xlsx`,
      sheetName: 'Uji Air',
      header,
      rows,
    })
  }

  async function loadTests() {
    if (!supabase || !profile) {
      console.error('Supabase or profile not available for water quality tests')
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      console.log('Loading water quality tests for officer:', profile.id)
      const data = await fetchAllRows(
        'water_quality_tests',
        '*',
        (q) => (profile.role === 'kader' ? q.eq('officer_id', profile.id) : q),
        { column: 'test_date' },
      )
      console.log('Load water quality tests result:', { dataLength: data?.length })
      
      if (!data || data.length === 0) {
        console.log('No water quality tests found')
        setTests([])
        setLoading(false)
        return
      }
      
      setTests((data as WaterQualityTestRow[]).map(mapWaterQualityTestRow))
      console.log('Water quality tests loaded successfully:', data.length)
    } catch (err) {
      console.error('Unexpected error in loadTests:', err)
      setError(`Terjadi kesalahan: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  // Load tests when profile is available (locations not required for fetching by officer_id)
  useEffect(() => {
    if (profile) {
      void loadTests()
    } else {
      setLoading(false)
    }
  }, [profile])

  function openForm(test?: WaterQualityTest) {
    setEditing(test ?? null)
    setError('')
    if (test) {
      setFormData({
        locationId: test.locationId,
        testDate: test.testDate,
        // Handle both new and old structure - if waterTemperatureValue doesn't exist, it might be in temperatureValue
        waterTemperatureValue: test.waterTemperatureValue?.toString() || (test as any).temperatureValue?.toString() || '',
        waterTemperatureUnit: test.waterTemperatureUnit || (test as any).temperatureUnit || 'C',
        airTemperatureValue: test.airTemperatureValue?.toString() || '',
        airTemperatureUnit: test.airTemperatureUnit || 'C',
        tdsValue: test.tdsValue?.toString() || '',
        turbidityValue: test.turbidityValue?.toString() || '',
        colorValue: test.colorValue || '',
        odorValue: test.odorValue || '',
        phValue: test.phValue?.toString() || '',
        nitriteValue: test.nitriteValue?.toString() || '',
        nitrateValue: test.nitrateValue?.toString() || '',
        chromiumValue: test.chromiumValue?.toString() || '',
        ironValue: test.ironValue?.toString() || '',
        manganeseValue: test.manganeseValue?.toString() || '',
        chlorineValue: test.chlorineValue?.toString() || '',
        fluorideValue: test.fluorideValue?.toString() || '',
        aluminumValue: test.aluminumValue?.toString() || '',
        eColiValue: test.eColiValue?.toString() || '',
        coliformValue: test.coliformValue?.toString() || '',
        notes: test.notes || '',
      })
    } else {
      setFormData({
        locationId: '',
        testDate: new Date().toISOString().split('T')[0],
        waterTemperatureValue: '',
        waterTemperatureUnit: 'C',
        airTemperatureValue: '',
        airTemperatureUnit: 'C',
        tdsValue: '',
        turbidityValue: '',
        colorValue: '',
        odorValue: '',
        phValue: '',
        nitriteValue: '',
        nitrateValue: '',
        chromiumValue: '',
        ironValue: '',
        manganeseValue: '',
        chlorineValue: '',
        fluorideValue: '',
        aluminumValue: '',
        eColiValue: '',
        coliformValue: '',
        notes: '',
      })
    }
    setFormOpen(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !profile) return
    
    setSubmitting(true)
    setError('')

    // Validation: Check if all required fields are filled
    if (!formData.locationId) {
      setError('Lokasi harus dipilih')
      setSubmitting(false)
      return
    }
    if (!formData.testDate) {
      setError('Tanggal uji harus diisi')
      setSubmitting(false)
      return
    }

    // Validasi input kolom entry (kecuali Catatan): hanya angka atau simbol matematika (<, >, =, +, -, /, koma, titik)
    for (const field of ujiAirEntryFields) {
      const value = String(formData[field.key] ?? '')
      if (!isUjiAirValueValid(value, 'final')) {
        setError(`Nilai ${field.label} hanya boleh berupa angka atau simbol (<, >, =, +, -, /, koma, titik).`)
        setSubmitting(false)
        return
      }
    }

    try {
      // Try with new column structure first
      // Warna/Bau/Catatan = teks bebas; kolom ukur = angka/simbol (sudah divalidasi di atas).
      const basePayload = {
        location_id: formData.locationId,
        test_date: formData.testDate,
        water_temperature_value: toDbUjiAirValue(formData.waterTemperatureValue),
        water_temperature_unit: formData.waterTemperatureUnit,
        air_temperature_value: toDbUjiAirValue(formData.airTemperatureValue),
        air_temperature_unit: formData.airTemperatureUnit,
        tds_value: toDbUjiAirValue(formData.tdsValue),
        turbidity_value: toDbUjiAirValue(formData.turbidityValue),
        color_value: toDbTextValue(formData.colorValue),
        odor_value: toDbTextValue(formData.odorValue),
        ph_value: toDbUjiAirValue(formData.phValue),
        nitrite_value: toDbUjiAirValue(formData.nitriteValue),
        nitrate_value: toDbUjiAirValue(formData.nitrateValue),
        chromium_value: toDbUjiAirValue(formData.chromiumValue),
        iron_value: toDbUjiAirValue(formData.ironValue),
        manganese_value: toDbUjiAirValue(formData.manganeseValue),
        chlorine_value: toDbUjiAirValue(formData.chlorineValue),
        fluoride_value: toDbUjiAirValue(formData.fluorideValue),
        aluminum_value: toDbUjiAirValue(formData.aluminumValue),
        e_coli_value: toDbUjiAirValue(formData.eColiValue),
        coliform_value: toDbUjiAirValue(formData.coliformValue),
        notes: toDbTextValue(formData.notes),
      }
      // officer_id hanya di-set saat insert; saat edit pertahankan pemilik asli
      // agar edit oleh admin tidak mencuri kepemilikan data.
      let payload = editing ? basePayload : { ...basePayload, officer_id: profile.id }

      let result
      if (editing) {
        result = await supabase.from('water_quality_tests').update(payload).eq('id', editing.id)
      } else {
        result = await supabase.from('water_quality_tests').insert(payload)
      }

      // If new columns don't exist, fall back to old structure
      if (result.error && result.error.message.includes('column') && result.error.message.includes('does not exist')) {
        console.log('New columns not found, using fallback to old structure')
        
        // Fallback to old column structure for backward compatibility
        const fallbackBase: any = {
          location_id: formData.locationId,
          test_date: formData.testDate,
          temperature_value: toDbUjiAirValue(formData.waterTemperatureValue),
          temperature_unit: formData.waterTemperatureUnit,
          tds_value: toDbUjiAirValue(formData.tdsValue),
          turbidity_value: toDbUjiAirValue(formData.turbidityValue),
          color_value: toDbTextValue(formData.colorValue),
          odor_value: toDbTextValue(formData.odorValue),
          ph_value: toDbUjiAirValue(formData.phValue),
          nitrite_value: toDbUjiAirValue(formData.nitriteValue),
          nitrate_value: toDbUjiAirValue(formData.nitrateValue),
          chromium_value: toDbUjiAirValue(formData.chromiumValue),
          iron_value: toDbUjiAirValue(formData.ironValue),
          manganese_value: toDbUjiAirValue(formData.manganeseValue),
          chlorine_value: toDbUjiAirValue(formData.chlorineValue),
          fluoride_value: toDbUjiAirValue(formData.fluorideValue),
          aluminum_value: toDbUjiAirValue(formData.aluminumValue),
          e_coli_value: toDbUjiAirValue(formData.eColiValue),
          coliform_value: toDbUjiAirValue(formData.coliformValue),
          notes: toDbTextValue(formData.notes),
        }
        const fallbackPayload: any = editing ? fallbackBase : { ...fallbackBase, officer_id: profile.id }

        if (editing) {
          result = await supabase.from('water_quality_tests').update(fallbackPayload).eq('id', editing.id)
        } else {
          result = await supabase.from('water_quality_tests').insert(fallbackPayload)
        }
      }

      if (result.error) throw result.error

      setFormOpen(false)
      void loadTests()
    } catch (err) {
      console.error('Save error:', err)
      setError(err instanceof Error ? err.message : 'Gagal menyimpan hasil uji')
    } finally {
      setSubmitting(false)
    }
  }

  async function remove(test: WaterQualityTest) {
    if (!window.confirm(`Hapus hasil uji tanggal ${test.testDate}?`)) return
    if (!supabase) return

    const { error } = await supabase.from('water_quality_tests').delete().eq('id', test.id)
    if (error) {
      window.alert(`Gagal menghapus hasil uji: ${error.message}`)
      return
    }
    void loadTests()
  }

  if (loading) return <section className="master-page"><div className="empty-state"><span>💧</span><h2>Memuat data uji air…</h2></div></section>

  // Nomor urut otomatis untuk field entry (tampil di form saja, tidak mengubah skema DB).
  let entryNo = 0
  const nextEntryNo = () => ++entryNo

  return <section className="master-page">
    <div className="page-heading">
      <div><p className="eyebrow">PEMERIKSAAN</p><h1>Hasil Uji Pemeriksaan Air</h1><p>Kelola hasil uji kualitas air dari berbagai lokasi.</p></div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <button className="secondary" onClick={exportExcel} type="button" disabled={filteredTests.length === 0}>Export Excel</button>
        <button className="primary" onClick={() => openForm()} type="button">+ Tambah Uji Air</button>
      </div>
    </div>

    {formOpen && <form className="entry-form compact-form" onSubmit={save}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PEMERIKSAAN</p>
          <h1>{editing ? 'Edit' : 'Tambah'} Uji Air</h1>
          <p>Lengkapi data hasil uji pemeriksaan air.</p>
        </div>
      </div>
      {error && <div className="error-message">{error}</div>}

      <section className="form-section">
        <h2>Informasi Uji</h2>
        <div className="form-grid">
          <label>Lokasi
<LocationSearchSelect inputId="location-list-air" locations={locations} value={formData.locationId} onChange={(id) => { setFormData({ ...formData, locationId: id }) }} />
            <small style={{ display: 'block', marginTop: '6px', color: 'var(--muted)' }}>
              Kelurahan: {getLocationInfo(formData.locationId).kelurahanName}
            </small>
          </label>
          <label>Tanggal
            <input type="date" value={formData.testDate} onChange={(e) => setFormData({ ...formData, testDate: e.target.value })} required />
          </label>
        </div>
      </section>

      <section className="form-section">
        <h2>Fisik</h2>
        <div className="form-grid">
          <label><span className="entry-no">{nextEntryNo()}.</span> Suhu Udara
            <div className="inline-fields">
              <input type="text" inputMode="text" value={formData.airTemperatureValue} onChange={(e) => setValidatedUjiValue('airTemperatureValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." />
              <select value={formData.airTemperatureUnit} onChange={(e) => setFormData({ ...formData, airTemperatureUnit: e.target.value as 'K' | 'C' | 'F' | 'R' })}>
                <option value="K">K</option>
                <option value="C">C</option>
                <option value="F">F</option>
                <option value="R">R</option>
              </select>
            </div>
          </label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Suhu Air
            <div className="inline-fields">
              <input type="text" inputMode="text" value={formData.waterTemperatureValue} onChange={(e) => setValidatedUjiValue('waterTemperatureValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." />
              <select value={formData.waterTemperatureUnit} onChange={(e) => setFormData({ ...formData, waterTemperatureUnit: e.target.value as 'K' | 'C' | 'F' | 'R' })}>
                <option value="K">K</option>
                <option value="C">C</option>
                <option value="F">F</option>
                <option value="R">R</option>
              </select>
            </div>
          </label>
          <label><span className="entry-no">{nextEntryNo()}.</span> TDS (mg/L)<input value={formData.tdsValue} onChange={(e) => setValidatedUjiValue('tdsValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Kekeruhan (NTU)<input value={formData.turbidityValue} onChange={(e) => setValidatedUjiValue('turbidityValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Warna (TCU)<input value={formData.colorValue} onChange={(e) => setFormData({ ...formData, colorValue: e.target.value })} placeholder="Mis. Jernih, Keruh..." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Bau<input value={formData.odorValue} onChange={(e) => setFormData({ ...formData, odorValue: e.target.value })} placeholder="Mis. Tidak berbau..." /></label>
        </div>
      </section>

      <section className="form-section">
        <h2>Kimia</h2>
        <div className="form-grid">
          <label><span className="entry-no">{nextEntryNo()}.</span> pH<input value={formData.phValue} onChange={(e) => setValidatedUjiValue('phValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Nitrat (mg/L)<input value={formData.nitrateValue} onChange={(e) => setValidatedUjiValue('nitrateValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Nitrit (mg/L)<input value={formData.nitriteValue} onChange={(e) => setValidatedUjiValue('nitriteValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Chromium (mg/L)<input value={formData.chromiumValue} onChange={(e) => setValidatedUjiValue('chromiumValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Besi (mg/L)<input value={formData.ironValue} onChange={(e) => setValidatedUjiValue('ironValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Mangan (mg/L)<input value={formData.manganeseValue} onChange={(e) => setValidatedUjiValue('manganeseValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Chlorine (mg/L)<input value={formData.chlorineValue} onChange={(e) => setValidatedUjiValue('chlorineValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Fluorida (mg/L)<input value={formData.fluorideValue} onChange={(e) => setValidatedUjiValue('fluorideValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Aluminium (mg/L)<input value={formData.aluminumValue} onChange={(e) => setValidatedUjiValue('aluminumValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
        </div>
      </section>

      <section className="form-section">
        <h2>Mikrobiologi</h2>
        <div className="form-grid">
          <label><span className="entry-no">{nextEntryNo()}.</span> E-coli (MPN/100ml)<input value={formData.eColiValue} onChange={(e) => setValidatedUjiValue('eColiValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Coliform (MPN/100ml)<input value={formData.coliformValue} onChange={(e) => setValidatedUjiValue('coliformValue', e.target.value)} placeholder="Angka/simbol: < > = + - / , ." /></label>
        </div>
      </section>

      <section className="form-section">
        <h2>Catatan</h2>
        <div className="form-grid">
          <label className="wide"><span className="entry-no">{nextEntryNo()}.</span> Catatan<textarea className="notes-textarea" style={{ width: '100%', minHeight: '120px', height: '120px' }} value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} rows={5} placeholder="Catatan (bebas)..." /></label>
        </div>
      </section>

      <div className="form-actions" style={{ marginTop: '16px' }}>
        <button className="secondary" onClick={() => setFormOpen(false)} type="button">Kembali</button>
        <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan...' : 'Simpan'}</button>
      </div>
    </form>}

    {!formOpen && tests.length === 0 && <div className="empty-state"><span>💧</span><h2>Belum ada data uji air</h2><p>Klik tombol di atas untuk menambahkan hasil uji air baru.</p></div>}

    {!formOpen && tests.length > 0 && (
      <>
        {/* Filter Lokasi, Tanggal & Pencarian (versi ringkas, sama dengan Entry Data) */}
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Pencarian
              <input 
                type="text" 
                value={searchQuery} 
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari lokasi, kelurahan, atau tanggal..." 
              />
            </label>
            <label>Filter Kelurahan
              <select 
                value={filterKelurahanId} 
                onChange={(e) => { 
                  setFilterKelurahanId(e.target.value)
                }}
              >
                <option value="">Semua Kelurahan</option>
                {kelurahan.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select>
            </label>
            <label>Tanggal Awal
              <input
                type="date"
                value={filterStart}
                onChange={(e) => setFilterStart(e.target.value)}
              />
            </label>
            <label>Tanggal Akhir
              <input
                type="date"
                value={filterEnd}
                onChange={(e) => setFilterEnd(e.target.value)}
                min={filterStart || undefined}
              />
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {filteredTests.length} dari {tests.length} data
                {searchQuery.trim() && <span style={{ color: '#b45309', fontWeight: 700 }}> · pencarian mengabaikan rentang tanggal</span>}
              </span>
              <button 
                className="secondary" 
                type="button"
                onClick={() => { setFilterKelurahanId(''); setFilterStart(defaultFilterStart()); setFilterEnd(defaultFilterEnd()); setSearchQuery('') }}
              >
                Reset Filter
              </button>
            </div>
          </div>
        </div>
        <div className="data-table-container">
          <table className="data-table uji-air-table">
          <thead>
            <tr>
              <th style={{ width: '50px' }}>No</th>
              <th>Tanggal Uji</th>
              <th>Lokasi</th>
              <th>Suhu Udara</th>
              <th>Suhu Air</th>
              <th>TDS</th>
              <th>Kekeruhan</th>
              <th>Warna</th>
              <th>Bau</th>
              <th>pH</th>
              <th>Nitrat</th>
              <th>Nitrit</th>
              <th>Chromium</th>
              <th>Besi</th>
              <th>Mangan</th>
              <th>Chlorine</th>
              <th>Fluorida</th>
              <th>Aluminium</th>
              <th>E-coli</th>
              <th>Coliform</th>
              <th>Catatan</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filteredTests.length === 0 && (
              <tr><td colSpan={23} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada data yang cocok dengan pencarian/filter yang aktif. Ubah kata kunci atau tanggal, atau klik Reset Filter.</td></tr>
            )}
            {filteredTests.map((test, index) => {
              const locationInfo = getLocationInfo(test.locationId)
              return (
                <tr key={test.id}>
                  <td style={{ textAlign: 'center', fontWeight: '600' }}>{index + 1}</td>
                  <td>{test.testDate}</td>
                  <td><strong>{locationInfo.name}</strong>{locationInfo.kelurahanName && <> <br /><small>{locationInfo.kelurahanName}</small></>}</td>
                  <td className={isEmptyUjiAirValue(test.airTemperatureValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.airTemperatureValue, test.airTemperatureUnit)}</td>
                  <td className={isEmptyUjiAirValue(test.waterTemperatureValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.waterTemperatureValue, test.waterTemperatureUnit)}</td>
                  <td className={isEmptyUjiAirValue(test.tdsValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.tdsValue)}</td>
                  <td className={isEmptyUjiAirValue(test.turbidityValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.turbidityValue)}</td>
                  <td className={isEmptyUjiAirValue(test.colorValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.colorValue)}</td>
                  <td className={isEmptyUjiAirValue(test.odorValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.odorValue)}</td>
                  <td className={isEmptyUjiAirValue(test.phValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.phValue)}</td>
                  <td className={isEmptyUjiAirValue(test.nitrateValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.nitrateValue)}</td>
                  <td className={isEmptyUjiAirValue(test.nitriteValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.nitriteValue)}</td>
                  <td className={isEmptyUjiAirValue(test.chromiumValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.chromiumValue)}</td>
                  <td className={isEmptyUjiAirValue(test.ironValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.ironValue)}</td>
                  <td className={isEmptyUjiAirValue(test.manganeseValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.manganeseValue)}</td>
                  <td className={isEmptyUjiAirValue(test.chlorineValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.chlorineValue)}</td>
                  <td className={isEmptyUjiAirValue(test.fluorideValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.fluorideValue)}</td>
                  <td className={isEmptyUjiAirValue(test.aluminumValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.aluminumValue)}</td>
                  <td className={isEmptyUjiAirValue(test.eColiValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.eColiValue)}</td>
                  <td className={isEmptyUjiAirValue(test.coliformValue) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.coliformValue)}</td>
                  <td className={isEmptyUjiAirValue(test.notes) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.notes)}</td>
                  <td>
                    <div className="entry-actions">
                      <button className="text-button btn-edit" onClick={() => openForm(test)} type="button">Edit</button>
                      <button className="text-button btn-delete" onClick={() => remove(test)} type="button">Hapus</button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      </>
    )}
  </section>
}

function UjiUdaraPage({ profile, locations, kelurahan, airTests, setAirTests }: { 
  profile: UserProfile | null; 
  locations: Location[]; 
  kelurahan: Region[];
  airTests: AirQualityTest[];
  setAirTests: (tests: AirQualityTest[]) => void;
}) {
  const tests = airTests
  const setTests = setAirTests
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AirQualityTest | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  // State untuk filter lokasi
  const [filterKelurahanId, setFilterKelurahanId] = useState('')
  const [filterStart, setFilterStart] = useState(defaultFilterStart)
  const [filterEnd, setFilterEnd] = useState(defaultFilterEnd)
  const [searchQuery, setSearchQuery] = useState('')
  
  // Filter tests berdasarkan filter yang dipilih
  const filteredTests = tests.filter(test => {
    if (filterKelurahanId) {
      const location = locations.find(loc => loc.id === test.locationId)
      if (location?.kelurahanId !== filterKelurahanId) return false
    }
    // Pencarian bebas: saat kata kunci diisi, rentang tanggal DIABAIKAN.
    const hasKeyword = searchQuery.trim().length > 0
    if (!hasKeyword && !inISODateRange(test.testDate, filterStart, filterEnd)) return false
    if (hasKeyword) {
      const query = searchQuery.toLowerCase()
      const info = getLocationInfo(test.locationId)
      if (!info.name.toLowerCase().includes(query) && !info.kelurahanName.toLowerCase().includes(query) && !test.testDate.toLowerCase().includes(query)) return false
    }
    return true
  })

  const [formData, setFormData] = useState({
    locationId: '',
    testDate: new Date().toISOString().split('T')[0],
    temperature1: '', temperature2: '', temperature3: '',
    temperatureUnit: 'C' as 'K' | 'C' | 'F' | 'R',
    humidity1: '', humidity2: '', humidity3: '',
    noise1: '', noise2: '', noise3: '',
    lighting1: '', lighting2: '', lighting3: '',
    pm25_1: '', pm25_2: '', pm25_3: '',
    pm10_1: '', pm10_2: '', pm10_3: '',
    ventilationRate1: '', ventilationRate2: '', ventilationRate3: '',
    notes: '',
  })

  // Helper function to get location name and kelurahan
  function getLocationInfo(locationId: string) {
    const location = locations.find(l => l.id === locationId)
    if (!location) return { name: 'Lokasi tidak ditemukan', kelurahanName: '-' }
    const kelurahanData = kelurahan.find(k => k.id === location.kelurahanId)
    return { 
      name: location.name, 
      kelurahanName: kelurahanData?.name || '-' 
    }
  }

  function exportExcel() {
    if (filteredTests.length === 0) {
      window.alert('Tidak ada data uji udara untuk diexport.')
      return
    }
    const header = [
      'No',
      'Tanggal Uji',
      'Lokasi',
      'Suhu 1/2/3',
      'Kelembapan 1/2/3',
      'Ventilasi 1/2/3',
      'PM 2.5 1/2/3',
      'PM 10 1/2/3',
      'Kebisingan 1/2/3',
      'Pencahayaan 1/2/3',
      'Catatan',
    ]
    const rows = filteredTests.map((test, index) => {
      const info = getLocationInfo(test.locationId)
      const lokasiCell = info.kelurahanName ? `${info.name}\n${info.kelurahanName}` : info.name
      return [
        index + 1,
        test.testDate,
        lokasiCell,
        `${test.temperature1 || 0}/${test.temperature2 || 0}/${test.temperature3 || 0}`,
        `${test.humidity1 || 0}/${test.humidity2 || 0}/${test.humidity3 || 0}`,
        `${test.ventilationRate1 || 0}/${test.ventilationRate2 || 0}/${test.ventilationRate3 || 0}`,
        `${test.pm25_1 || 0}/${test.pm25_2 || 0}/${test.pm25_3 || 0}`,
        `${test.pm10_1 || 0}/${test.pm10_2 || 0}/${test.pm10_3 || 0}`,
        `${test.noise1 || 0}/${test.noise2 || 0}/${test.noise3 || 0}`,
        `${test.lighting1 || 0}/${test.lighting2 || 0}/${test.lighting3 || 0}`,
        test.notes || '',
      ]
    })
    const today = new Date().toISOString().slice(0, 10)
    exportToExcel({
      fileName: `uji_udara_${today}.xlsx`,
      sheetName: 'Uji Udara',
      header,
      rows,
    })
  }

  async function loadTests() {
    if (!supabase || !profile) {
      console.error('Supabase or profile not available for air quality tests')
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      console.log('Loading air quality tests for officer:', profile.id)
      const data = await fetchAllRows(
        'air_quality_tests',
        '*',
        (q) => (profile.role === 'kader' ? q.eq('officer_id', profile.id) : q),
        { column: 'test_date' },
      )
      console.log('Load air quality tests result:', { dataLength: data?.length })
      
      if (!data || data.length === 0) {
        console.log('No air quality tests found')
        setTests([])
        setLoading(false)
        return
      }
      
      setTests((data as AirQualityTestRow[]).map(mapAirQualityTestRow))
      console.log('Air quality tests loaded successfully:', data.length)
    } catch (err) {
      console.error('Unexpected error in loadTests:', err)
      setError(`Terjadi kesalahan: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  // Load tests when profile is available (locations not required for fetching by officer_id)
  useEffect(() => {
    if (profile) {
      void loadTests()
    } else {
      setLoading(false)
    }
  }, [profile])

  function openForm(test?: AirQualityTest) {
    setEditing(test ?? null)
    setError('')
    if (test) {
      setFormData({
        locationId: test.locationId,
        testDate: test.testDate,
        temperature1: test.temperature1?.toString() || '',
        temperature2: test.temperature2?.toString() || '',
        temperature3: test.temperature3?.toString() || '',
        temperatureUnit: test.temperatureUnit,
        humidity1: test.humidity1?.toString() || '',
        humidity2: test.humidity2?.toString() || '',
        humidity3: test.humidity3?.toString() || '',
        noise1: test.noise1?.toString() || '',
        noise2: test.noise2?.toString() || '',
        noise3: test.noise3?.toString() || '',
        lighting1: test.lighting1?.toString() || '',
        lighting2: test.lighting2?.toString() || '',
        lighting3: test.lighting3?.toString() || '',
        pm25_1: test.pm25_1?.toString() || '',
        pm25_2: test.pm25_2?.toString() || '',
        pm25_3: test.pm25_3?.toString() || '',
        pm10_1: test.pm10_1?.toString() || '',
        pm10_2: test.pm10_2?.toString() || '',
        pm10_3: test.pm10_3?.toString() || '',
        ventilationRate1: test.ventilationRate1?.toString() || '',
        ventilationRate2: test.ventilationRate2?.toString() || '',
        ventilationRate3: test.ventilationRate3?.toString() || '',
        notes: test.notes || '',
      })
    } else {
      setFormData({
        locationId: '',
        testDate: new Date().toISOString().split('T')[0],
        temperature1: '', temperature2: '', temperature3: '',
        temperatureUnit: 'C',
        humidity1: '', humidity2: '', humidity3: '',
        noise1: '', noise2: '', noise3: '',
        lighting1: '', lighting2: '', lighting3: '',
        pm25_1: '', pm25_2: '', pm25_3: '',
        pm10_1: '', pm10_2: '', pm10_3: '',
        ventilationRate1: '', ventilationRate2: '', ventilationRate3: '',
        notes: '',
      })
    }
    setFormOpen(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !profile) return
    
    setSubmitting(true)
    setError('')

    // Validation: Check if all required fields are filled
    if (!formData.locationId) {
      setError('Lokasi harus dipilih')
      setSubmitting(false)
      return
    }
    if (!formData.testDate) {
      setError('Tanggal uji harus diisi')
      setSubmitting(false)
      return
    }

    try {
      const numericFields: Array<{ key: string; label: string; value: string }> = [
        { key: 'temperature_1', label: 'Suhu 1', value: formData.temperature1 },
        { key: 'temperature_2', label: 'Suhu 2', value: formData.temperature2 },
        { key: 'temperature_3', label: 'Suhu 3', value: formData.temperature3 },
        { key: 'humidity_1', label: 'Kelembapan 1', value: formData.humidity1 },
        { key: 'humidity_2', label: 'Kelembapan 2', value: formData.humidity2 },
        { key: 'humidity_3', label: 'Kelembapan 3', value: formData.humidity3 },
        { key: 'ventilation_rate_1', label: 'Ventilasi 1', value: formData.ventilationRate1 },
        { key: 'ventilation_rate_2', label: 'Ventilasi 2', value: formData.ventilationRate2 },
        { key: 'ventilation_rate_3', label: 'Ventilasi 3', value: formData.ventilationRate3 },
        { key: 'pm25_1', label: 'PM 2.5 ke-1', value: formData.pm25_1 },
        { key: 'pm25_2', label: 'PM 2.5 ke-2', value: formData.pm25_2 },
        { key: 'pm25_3', label: 'PM 2.5 ke-3', value: formData.pm25_3 },
        { key: 'pm10_1', label: 'PM 10 ke-1', value: formData.pm10_1 },
        { key: 'pm10_2', label: 'PM 10 ke-2', value: formData.pm10_2 },
        { key: 'pm10_3', label: 'PM 10 ke-3', value: formData.pm10_3 },
        { key: 'noise_1', label: 'Kebisingan 1', value: formData.noise1 },
        { key: 'noise_2', label: 'Kebisingan 2', value: formData.noise2 },
        { key: 'noise_3', label: 'Kebisingan 3', value: formData.noise3 },
        { key: 'lighting_1', label: 'Pencahayaan 1', value: formData.lighting1 },
        { key: 'lighting_2', label: 'Pencahayaan 2', value: formData.lighting2 },
        { key: 'lighting_3', label: 'Pencahayaan 3', value: formData.lighting3 },
      ]
      const parsed: Record<string, number | null> = {}
      for (const field of numericFields) {
        const result = parseUjiUdaraNumber(field.value)
        if (result === 'invalid') {
          setError(`Nilai ${field.label} harus berupa angka (koma desimal boleh, mis. 25,5).`)
          setSubmitting(false)
          return
        }
        parsed[field.key] = result
      }
      const basePayload = {
        location_id: formData.locationId,
        test_date: formData.testDate,
        temperature_1: parsed.temperature_1,
        temperature_2: parsed.temperature_2,
        temperature_3: parsed.temperature_3,
        temperature_unit: formData.temperatureUnit,
        humidity_1: parsed.humidity_1,
        humidity_2: parsed.humidity_2,
        humidity_3: parsed.humidity_3,
        noise_1: parsed.noise_1,
        noise_2: parsed.noise_2,
        noise_3: parsed.noise_3,
        lighting_1: parsed.lighting_1,
        lighting_2: parsed.lighting_2,
        lighting_3: parsed.lighting_3,
        pm25_1: parsed.pm25_1,
        pm25_2: parsed.pm25_2,
        pm25_3: parsed.pm25_3,
        pm10_1: parsed.pm10_1,
        pm10_2: parsed.pm10_2,
        pm10_3: parsed.pm10_3,
        ventilation_rate_1: parsed.ventilation_rate_1,
        ventilation_rate_2: parsed.ventilation_rate_2,
        ventilation_rate_3: parsed.ventilation_rate_3,
        notes: formData.notes || null,
      }
      // officer_id hanya di-set saat insert; saat edit pertahankan pemilik asli.
      const payload = editing ? basePayload : { ...basePayload, officer_id: profile.id }

      let result
      if (editing) {
        result = await supabase.from('air_quality_tests').update(payload).eq('id', editing.id)
      } else {
        result = await supabase.from('air_quality_tests').insert(payload)
      }

      if (result.error) throw result.error

      setFormOpen(false)
      void loadTests()
    } catch (err) {
      console.error('Save error:', err)
      setError(err instanceof Error ? err.message : 'Gagal menyimpan hasil uji')
    } finally {
      setSubmitting(false)
    }
  }

  async function remove(test: AirQualityTest) {
    if (!window.confirm(`Hapus hasil uji tanggal ${test.testDate}?`)) return
    if (!supabase) return

    const { error } = await supabase.from('air_quality_tests').delete().eq('id', test.id)
    if (error) {
      window.alert(`Gagal menghapus hasil uji: ${error.message}`)
      return
    }
    void loadTests()
  }

  if (loading) return <section className="master-page"><div className="empty-state"><span>🌬️</span><h2>Memuat data uji udara…</h2></div></section>

  // Nomor urut otomatis untuk field entry (tampil di form saja, tidak mengubah skema DB).
  let entryNo = 0
  const nextEntryNo = () => ++entryNo

  return <section className="master-page">
    <div className="page-heading">
      <div><p className="eyebrow">PEMERIKSAAN</p><h1>Hasil Uji Kualitas Udara</h1><p>Kelola hasil uji kualitas udara dari berbagai lokasi.</p></div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <button className="secondary" onClick={exportExcel} type="button" disabled={filteredTests.length === 0}>Export Excel</button>
        <button className="primary" onClick={() => openForm()} type="button">+ Tambah Uji Udara</button>
      </div>
    </div>

    {formOpen && <form className="entry-form compact-form" onSubmit={save}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PEMERIKSAAN</p>
          <h1>{editing ? 'Edit' : 'Tambah'} Uji Udara</h1>
          <p>Lengkapi data hasil uji kualitas udara.</p>
        </div>
      </div>
      {error && <div className="error-message">{error}</div>}

      <section className="form-section">
        <h2>Informasi Uji</h2>
        <div className="form-grid">
          <label>Lokasi
<LocationSearchSelect inputId="location-list-udara" locations={locations} value={formData.locationId} onChange={(id) => { setFormData({ ...formData, locationId: id }) }} />
            <small style={{ display: 'block', marginTop: '6px', color: 'var(--muted)' }}>
              Kelurahan: {getLocationInfo(formData.locationId).kelurahanName}
            </small>
          </label>
          <label>Tanggal
            <input type="date" value={formData.testDate} onChange={(e) => setFormData({ ...formData, testDate: e.target.value })} required />
          </label>
        </div>
      </section>

      <section className="form-section">
        <h2>Parameter Udara</h2>
        <div className="form-grid">
          <label><span className="entry-no">{nextEntryNo()}.</span> Suhu (°C)
            <div className="inline-fields">
              <input value={formData.temperature1} onChange={(e) => setFormData({ ...formData, temperature1: e.target.value })} placeholder="1" />
              <input value={formData.temperature2} onChange={(e) => setFormData({ ...formData, temperature2: e.target.value })} placeholder="2" />
              <input value={formData.temperature3} onChange={(e) => setFormData({ ...formData, temperature3: e.target.value })} placeholder="3" />
              <select value={formData.temperatureUnit} onChange={(e) => setFormData({ ...formData, temperatureUnit: e.target.value as 'K' | 'C' | 'F' | 'R' })}>
                <option value="K">K</option>
                <option value="C">C</option>
                <option value="F">F</option>
                <option value="R">R</option>
              </select>
            </div>
          </label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Kelembapan (%)
            <div className="inline-fields">
              <input value={formData.humidity1} onChange={(e) => setFormData({ ...formData, humidity1: e.target.value })} placeholder="1" />
              <input value={formData.humidity2} onChange={(e) => setFormData({ ...formData, humidity2: e.target.value })} placeholder="2" />
              <input value={formData.humidity3} onChange={(e) => setFormData({ ...formData, humidity3: e.target.value })} placeholder="3" />
            </div>
          </label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Ventilasi (m³/h)
            <div className="inline-fields">
              <input value={formData.ventilationRate1} onChange={(e) => setFormData({ ...formData, ventilationRate1: e.target.value })} placeholder="1" />
              <input value={formData.ventilationRate2} onChange={(e) => setFormData({ ...formData, ventilationRate2: e.target.value })} placeholder="2" />
              <input value={formData.ventilationRate3} onChange={(e) => setFormData({ ...formData, ventilationRate3: e.target.value })} placeholder="3" />
            </div>
          </label>
          <label><span className="entry-no">{nextEntryNo()}.</span> PM 2.5 (µg/m³)
            <div className="inline-fields">
              <input value={formData.pm25_1} onChange={(e) => setFormData({ ...formData, pm25_1: e.target.value })} placeholder="1" />
              <input value={formData.pm25_2} onChange={(e) => setFormData({ ...formData, pm25_2: e.target.value })} placeholder="2" />
              <input value={formData.pm25_3} onChange={(e) => setFormData({ ...formData, pm25_3: e.target.value })} placeholder="3" />
            </div>
          </label>
          <label><span className="entry-no">{nextEntryNo()}.</span> PM 10 (µg/m³)
            <div className="inline-fields">
              <input value={formData.pm10_1} onChange={(e) => setFormData({ ...formData, pm10_1: e.target.value })} placeholder="1" />
              <input value={formData.pm10_2} onChange={(e) => setFormData({ ...formData, pm10_2: e.target.value })} placeholder="2" />
              <input value={formData.pm10_3} onChange={(e) => setFormData({ ...formData, pm10_3: e.target.value })} placeholder="3" />
            </div>
          </label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Kebisingan (dB)
            <div className="inline-fields">
              <input value={formData.noise1} onChange={(e) => setFormData({ ...formData, noise1: e.target.value })} placeholder="1" />
              <input value={formData.noise2} onChange={(e) => setFormData({ ...formData, noise2: e.target.value })} placeholder="2" />
              <input value={formData.noise3} onChange={(e) => setFormData({ ...formData, noise3: e.target.value })} placeholder="3" />
            </div>
          </label>
          <label><span className="entry-no">{nextEntryNo()}.</span> Pencahayaan (lux)
            <div className="inline-fields">
              <input value={formData.lighting1} onChange={(e) => setFormData({ ...formData, lighting1: e.target.value })} placeholder="1" />
              <input value={formData.lighting2} onChange={(e) => setFormData({ ...formData, lighting2: e.target.value })} placeholder="2" />
              <input value={formData.lighting3} onChange={(e) => setFormData({ ...formData, lighting3: e.target.value })} placeholder="3" />
            </div>
          </label>
        </div>
      </section>

      <section className="form-section">
        <h2>Catatan</h2>
        <div className="form-grid">
          <label className="wide"><span className="entry-no">{nextEntryNo()}.</span> Catatan<textarea className="notes-textarea" style={{ width: '100%', minHeight: '120px', height: '120px' }} value={formData.notes} onChange={(e) => setFormData({ ...formData, notes: e.target.value })} rows={5} placeholder="Catatan..." /></label>
        </div>
      </section>

      <div className="form-actions" style={{ marginTop: '16px' }}>
        <button className="secondary" onClick={() => setFormOpen(false)} type="button">Kembali</button>
        <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan...' : 'Simpan'}</button>
      </div>
    </form>}

    {!formOpen && tests.length === 0 && <div className="empty-state"><span>🌬️</span><h2>Belum ada data uji udara</h2><p>Klik tombol di atas untuk menambahkan hasil uji udara baru.</p></div>}

    {!formOpen && tests.length > 0 && (
      <>
        {/* Filter Lokasi, Tanggal & Pencarian (versi ringkas, sama dengan Entry Data) */}
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Pencarian
              <input 
                type="text" 
                value={searchQuery} 
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari lokasi, kelurahan, atau tanggal..." 
              />
            </label>
            <label>Filter Kelurahan
              <select 
                value={filterKelurahanId} 
                onChange={(e) => setFilterKelurahanId(e.target.value)}
              >
                <option value="">Semua Kelurahan</option>
                {kelurahan.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select>
            </label>
            <label>Tanggal Awal
              <input
                type="date"
                value={filterStart}
                onChange={(e) => setFilterStart(e.target.value)}
              />
            </label>
            <label>Tanggal Akhir
              <input
                type="date"
                value={filterEnd}
                onChange={(e) => setFilterEnd(e.target.value)}
                min={filterStart || undefined}
              />
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {filteredTests.length} dari {tests.length} data
                {searchQuery.trim() && <span style={{ color: '#b45309', fontWeight: 700 }}> · pencarian mengabaikan rentang tanggal</span>}
              </span>
              <button 
                className="secondary" 
                type="button"
                onClick={() => { setFilterKelurahanId(''); setFilterStart(defaultFilterStart()); setFilterEnd(defaultFilterEnd()); setSearchQuery('') }}
              >
                Reset Filter
              </button>
            </div>
          </div>
        </div>
        <div className="data-table-container">
          <table className="data-table uji-air-table">
          <thead>
            <tr>
              <th style={{ width: '50px' }}>No</th>
              <th>Tanggal Uji</th>
              <th>Lokasi</th>
              <th>Suhu 1/2/3</th>
              <th>Kelembapan 1/2/3</th>
              <th>Ventilasi 1/2/3</th>
              <th>PM 2.5 1/2/3</th>
              <th>PM 10 1/2/3</th>
              <th>Kebisingan 1/2/3</th>
              <th>Pencahayaan 1/2/3</th>
              <th>Catatan</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {filteredTests.length === 0 && (
              <tr><td colSpan={12} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada data yang cocok dengan pencarian/filter yang aktif. Ubah kata kunci atau tanggal, atau klik Reset Filter.</td></tr>
            )}
            {filteredTests.map((test, index) => {
              const locationInfo = getLocationInfo(test.locationId)
              return (
              <tr key={test.id}>
                <td style={{ textAlign: 'center', fontWeight: '600' }}>{index + 1}</td>
                <td>{test.testDate}</td>
                <td><strong>{locationInfo.name}</strong>{locationInfo.kelurahanName && <> <br /><small>{locationInfo.kelurahanName}</small></>}</td>
                <td className={hasEmptyUjiUdaraValues([test.temperature1, test.temperature2, test.temperature3]) ? 'uji-udara-empty-cell' : undefined}>{formatUjiUdaraValues([test.temperature1, test.temperature2, test.temperature3])}</td>
                <td className={hasEmptyUjiUdaraValues([test.humidity1, test.humidity2, test.humidity3]) ? 'uji-udara-empty-cell' : undefined}>{formatUjiUdaraValues([test.humidity1, test.humidity2, test.humidity3])}</td>
                <td className={hasEmptyUjiUdaraValues([test.ventilationRate1, test.ventilationRate2, test.ventilationRate3]) ? 'uji-udara-empty-cell' : undefined}>{formatUjiUdaraValues([test.ventilationRate1, test.ventilationRate2, test.ventilationRate3])}</td>
                <td className={hasEmptyUjiUdaraValues([test.pm25_1, test.pm25_2, test.pm25_3]) ? 'uji-udara-empty-cell' : undefined}>{formatUjiUdaraValues([test.pm25_1, test.pm25_2, test.pm25_3])}</td>
                <td className={hasEmptyUjiUdaraValues([test.pm10_1, test.pm10_2, test.pm10_3]) ? 'uji-udara-empty-cell' : undefined}>{formatUjiUdaraValues([test.pm10_1, test.pm10_2, test.pm10_3])}</td>
                <td className={hasEmptyUjiUdaraValues([test.noise1, test.noise2, test.noise3]) ? 'uji-udara-empty-cell' : undefined}>{formatUjiUdaraValues([test.noise1, test.noise2, test.noise3])}</td>
                <td className={hasEmptyUjiUdaraValues([test.lighting1, test.lighting2, test.lighting3]) ? 'uji-udara-empty-cell' : undefined}>{formatUjiUdaraValues([test.lighting1, test.lighting2, test.lighting3])}</td>
                <td className={isEmptyUjiAirValue(test.notes) ? 'uji-empty-cell' : undefined}>{formatWaterValue(test.notes)}</td>
                <td>
                  <div className="entry-actions">
                    <button className="text-button btn-edit" onClick={() => openForm(test)} type="button">Edit</button>
                    <button className="text-button btn-delete" onClick={() => remove(test)} type="button">Hapus</button>
                  </div>
                </td>
              </tr>
            )})}
          </tbody>
        </table>
      </div>
    </>
    )}
  </section>
}

// Username tanpa "@" dipetakan ke domain internal, sama seperti saat login.
function toAuthEmail(identifier: string): string {
  return identifier.includes('@')
    ? identifier
    : `${identifier.replace(/^@/, '')}@sigesit.local`
}

// Baca parameter error dari hash tautan pemulihan (mis. alamat tujuan
// ditolak server), lalu bersihkan URL-nya. Dipanggil sekali saat mount.
function readRecoveryLinkError(): string {
  if (window.location.hash.length < 2) return ''
  const params = new URLSearchParams(window.location.hash.slice(1))
  const code = params.get('error_code') || params.get('error')
  if (!code) return ''
  try {
    const url = new URL(window.location.href)
    url.hash = ''
    window.history.replaceState(null, '', url.pathname + url.search)
  } catch { /* abaikan */ }
  return 'Tautan pemulihan tidak dapat digunakan. Minta tautan baru atau hubungi admin.'
}

// Gangguan jaringan/server sesaat (bukan salah kata sandi). Fetch yang terputus
// dilaporkan auth-js sebagai AuthRetryableFetchError dengan status 0.
function isTransientAuthError(error: { name?: string; status?: number } | null | undefined): boolean {
  if (!error) return false
  const status = error.status ?? 0
  return error.name === 'AuthRetryableFetchError' || status === 0 || status >= 500
}

// Pesan yang ditampilkan mengikuti penyebab sebenarnya, supaya pengguna tidak
// disalahkan ("kata sandi salah") ketika masalahnya ada di jaringan/versi app.
function describeSignInError(error: { status?: number; code?: string; message?: string }): string {
  if (isTransientAuthError(error)) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet, lalu tekan Masuk lagi.'
  }
  if (error.status === 429) {
    return 'Terlalu banyak percobaan masuk. Tunggu beberapa menit, lalu coba lagi.'
  }
  if (error.code === 'email_not_confirmed') {
    return 'Email belum diverifikasi. Hubungi admin untuk mengaktifkan akun.'
  }
  if (error.status === 400 || error.status === 401) {
    return 'Email/username atau kata sandi salah. Periksa Caps Lock dan isian otomatis (autofill) yang mungkin masih memakai kata sandi lama.'
  }
  return `Gagal masuk (${error.message || 'kesalahan tidak dikenal'}). Coba lagi atau hubungi admin.`
}

function LoginPage({ notice = '' }: { notice?: string }) {
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [resetSending, setResetSending] = useState(false)
  const [resetInfo, setResetInfo] = useState('')
  const [linkError, setLinkError] = useState(readRecoveryLinkError)
  const emailRef = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLinkError('')
    if (!supabase) { setError('Supabase belum dikonfigurasi.'); return }
    const data = new FormData(event.currentTarget)
    const identifier = String(data.get('email') ?? '').trim()
    // Akun dibuat sebagai <username>@sigesit.local; Supabase Auth hanya menerima email.
    const email = toAuthEmail(identifier)
    const password = String(data.get('password') ?? '')
    setSubmitting(true)
    // Login baru selalu memulai hitungan idle dari awal.
    localStorage.setItem(IDLE_STORAGE_KEY, String(Date.now()))
    try {
      let result = await supabase.auth.signInWithPassword({ email, password })
      // Koneksi yang putus tepat saat login (mis. jaringan seluler berganti atau
      // shell PWA lama aktif) membuat percobaan pertama gagal walau kredensial
      // benar. Ulangi sekali secara otomatis sebelum menampilkan error.
      if (result.error && isTransientAuthError(result.error)) {
        console.warn('Login gagal karena gangguan sementara, mencoba sekali lagi:', {
          name: result.error.name,
          status: result.error.status,
          message: result.error.message,
        })
        await new Promise((resolve) => setTimeout(resolve, 800))
        result = await supabase.auth.signInWithPassword({ email, password })
      }
      if (result.error) {
        console.error('Login gagal:', {
          name: result.error.name,
          status: result.error.status,
          code: result.error.code,
          message: result.error.message,
          identifier,
          buildVersion: __APP_VERSION__,
          online: navigator.onLine,
        })
        setError(describeSignInError(result.error))
      }
    } catch (err) {
      console.error('Login gagal (exception):', err)
      setError('Terjadi kesalahan saat menghubungi server. Periksa koneksi, lalu coba lagi.')
    } finally {
      setSubmitting(false)
    }
  }

  // Kirim tautan pemulihan ke email yang sedang diisi di form login.
  async function submitRecovery() {
    setError('')
    setLinkError('')
    setResetInfo('')
    if (!supabase) { setError('Supabase belum dikonfigurasi.'); return }
    if (isDemoSessionActive()) { setError('Mode demo aktif — fitur lupa password hanya berlaku untuk akun asli.'); return }
    const identifier = (emailRef.current?.value ?? '').trim()
    if (!identifier) {
      setError('Isi email atau username dulu, lalu tekan "Lupa password?".')
      emailRef.current?.focus()
      return
    }
    const email = toAuthEmail(identifier)
    setResetSending(true)
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      })
      if (resetError) {
        console.error('resetPasswordForEmail gagal:', resetError)
        setError('Gagal mengirim email pemulihan. Coba lagi nanti atau hubungi admin.')
        return
      }
      setResetInfo(`Tautan pemulihan sudah dikirim ke ${email}. Periksa inbox dan folder spam — tautan berlaku terbatas.`)
    } catch (err) {
      console.error('resetPasswordForEmail gagal:', err)
      setError('Gagal mengirim email pemulihan. Coba lagi nanti atau hubungi admin.')
    } finally {
      setResetSending(false)
    }
  }

  return <main className="auth-shell" style={{
    backgroundImage: 'url("/Aset/WhatsApp%20Image%202026-09-02%20at%201.21.00%20PM.jpeg")',
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
    position: 'relative'
  }}>
    {/* Overlay gelap untuk meningkatkan keterbacaan form */}
    <div style={{
      position: 'absolute',
      top: 0,
      left: 0,
      width: '100%',
      height: '100%',
      backgroundColor: 'rgba(0, 0, 0, 0.6)',
      zIndex: 0
    }}></div>
    <form className="auth-card" onSubmit={submit} style={{ position: 'relative', zIndex: 1 }}>
      <img className="brand-logo large" src="/Aset/logo-sigesit-mark.png" alt="Logo SIGESIT Sadakeling" />
      <h1>SIGESIT<span className="brand-sub">SADAKELING</span></h1>
      <p>Masuk untuk mengelola pendataan SIGESIT SADAKELING - KOTA CIMAHI.</p>
      {notice && <div className="auth-info" role="status">{notice}</div>}
      {(error || linkError) && <div className="auth-error">{error || linkError}</div>}
      {resetInfo && <div className="auth-info">{resetInfo}</div>}
      <label>Email / Username<input ref={emailRef} autoComplete="username" name="email" placeholder="email atau username" required type="text" /></label>
      <label>
        Kata sandi
        <div style={{ position: 'relative' }}>
          <input 
            autoComplete="current-password" 
            name="password" 
            required 
            type={showPassword ? 'text' : 'password'} 
            style={{ paddingRight: '45px' }}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            style={{
              position: 'absolute',
              right: '10px',
              top: '50%',
              transform: 'translateY(-50%)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
          >
            {showPassword ? (
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><path d="M1 12s9-7 17-7 6 5 6 7-6 7-6 7"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s9-7 17-7 6 5 6 7-6 7-6 7"></path><circle cx="12" cy="12" r="3"></circle></svg>
            )}
          </button>
        </div>
      </label>
      <button className="primary" disabled={submitting} type="submit">{submitting ? 'Memproses…' : 'Masuk'}</button>
      <button className="auth-forgot" disabled={resetSending} onClick={submitRecovery} type="button">
        {resetSending ? 'Mengirim tautan…' : 'Lupa password?'}
      </button>
      <p className="auth-copy">Copyright : Januari 2026</p>
    </form>
  </main>
}

function PenggunaPage({ kelurahan, rw, rt, currentUserId }: { kelurahan: Region[]; rw: Region[]; rt: Region[]; currentUserId?: string }) {
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<UserProfile | null>(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [selectedKelurahanId, setSelectedKelurahanId] = useState('')
  const [selectedRwId, setSelectedRwId] = useState('')
  // Kader: satu kelurahan + satu RW, tetapi boleh banyak RT.
  const [selectedRtIds, setSelectedRtIds] = useState<string[]>([])
  const [role, setRole] = useState<UserRole>('kader')
  const [moduleAccess, setModuleAccess] = useState<ModuleAccess>(getDefaultModuleAccess('kader'))
  const [usernameDraft, setUsernameDraft] = useState('')
  const [filterKelurahanId, setFilterKelurahanId] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const formRef = useRef<HTMLFormElement | null>(null)

  async function loadUsers() {
    if (!supabase) {
      console.error('Supabase client not available')
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      console.log('Loading users from profiles...')
      const { data, error: loadError } = await supabase.from('profiles').select('*').order('full_name')
      console.log('Load users result:', { data, error: loadError?.message, dataLength: data?.length })
      
      if (loadError) {
        console.error('Error loading users:', loadError)
        setError(`Gagal memuat data pengguna: ${loadError.message}`)
        setLoading(false)
        return
      }
      
      if (!data || data.length === 0) {
        console.log('No users found in database')
        setUsers([])
        setLoading(false)
        return
      }
      
      setUsers((data as ProfileRow[]).map(mapProfileRow))
      console.log('Users loaded successfully:', data.length)
    } catch (err) {
      console.error('Unexpected error in loadUsers:', err)
      setError(`Terjadi kesalahan: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadUsers() }, [])

  function generateUsername(nik: string): string {
    const last5Digits = nik.slice(-5)
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    let uniqueLetters = ''
    for (let i = 0; i < 3; i++) {
      uniqueLetters += letters.charAt(Math.floor(Math.random() * letters.length))
    }
    return last5Digits + uniqueLetters
  }

  // Must satisfy the backend password policy (upper, lower, digit, symbol), so guarantee
  // one character from each category before filling and shuffling the remainder.
  function generatePassword(): string {
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const lower = 'abcdefghijklmnopqrstuvwxyz'
    const numbers = '0123456789'
    const symbols = '!@#$%^&*'
    const all = upper + lower + numbers + symbols
    const pick = (set: string) => set.charAt(Math.floor(Math.random() * set.length))
    const chars = [pick(upper), pick(lower), pick(numbers), pick(symbols)]
    while (chars.length < 12) chars.push(pick(all))
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = chars[i]
      chars[i] = chars[j]
      chars[j] = tmp
    }
    return chars.join('')
  }

  // Module access is fully derived from role: super_admin = all, kader = entry only,
  // admin = the modules toggled in the form (pengguna is never grantable to admin).
  function resolveModuleAccess(nextRole: UserRole, current: ModuleAccess): ModuleAccess {
    if (nextRole === 'super_admin') return getDefaultModuleAccess('super_admin')
    if (nextRole === 'kader') return getDefaultModuleAccess('kader')
    return { ...current, pengguna: false }
  }

  function changeRole(nextRole: UserRole) {
    setRole(nextRole)
    // Saat LEVEL akses diganti, daftar modul diatur ulang ke default level
    // tersebut — bukan mewarisi centang level sebelumnya. Tanpa ini, user baru
    // yang defaultnya kader (Entry Data + CKG/POSBINDU aktif) lalu diganti ke
    // admin ikut membawa Entry & CKG/POSBINDU tanpa pernah dicentang manual,
    // sehingga admin bisa mengakses modul yang tidak diberikan aksesnya.
    setModuleAccess(nextRole === 'admin'
      ? { ...getDefaultModuleAccess('admin'), pengguna: false }
      : getDefaultModuleAccess(nextRole))
  }

  function openForm(user?: UserProfile) {
    setEditing(user ?? null)
    setError('')
    setSelectedKelurahanId(user?.kelurahanId ?? '')
    setSelectedRwId(user?.rwId ?? '')
    setSelectedRtIds(user ? (user.rtIds?.length ? user.rtIds : user.rtId ? [user.rtId] : []) : [])
    const nextRole = user?.role ?? 'kader'
    setRole(nextRole)
    setModuleAccess(user ? resolveModuleAccess(nextRole, user.moduleAccess) : getDefaultModuleAccess(nextRole))
    setUsernameDraft(user?.username ?? '')
    setFormOpen(true)
    // Otomatis arahkan layar ke form input (paling atas halaman).
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      formRef.current?.querySelector('input')?.focus({ preventScroll: true })
    }, 50)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    const data = new FormData(event.currentTarget)
    const nik = String(data.get('nik') ?? '').trim()
    
    // NIK uniqueness validation
    if (!editing && nik) {
      const { data: existingUser, error: nikLookupError } = await supabase.from('profiles').select('id').eq('nik', nik).maybeSingle()
      if (nikLookupError) {
        setError(isUnauthenticated(nikLookupError.message, null) ? SESSION_HELP : `Gagal memeriksa NIK: ${nikLookupError.message}`)
        return
      }
      if (existingUser) {
        setError('NIK sudah terdaftar. Gunakan NIK yang berbeda.')
        return
      }
    }

    const username = editing ? usernameDraft.trim() : generateUsername(nik)
    if (!username) { setError('Username wajib diisi.'); return }

    // Username uniqueness validation when it is changed on edit
    if (editing && username !== editing.username) {
      const { data: duplicateUsername, error: usernameLookupError } = await supabase.from('profiles').select('id').eq('username', username).neq('id', editing.id).maybeSingle()
      if (usernameLookupError) {
        setError(isUnauthenticated(usernameLookupError.message, null) ? SESSION_HELP : `Gagal memeriksa username: ${usernameLookupError.message}`)
        return
      }
      if (duplicateUsername) {
        setError('Username sudah digunakan pengguna lain. Gunakan username yang berbeda.')
        return
      }
    }

    // On edit the password is optional (blank = keep current); on create it is auto-generated.
    let password = String(data.get('password') ?? '').trim()
    if (!editing) password = generatePassword()

    // Kader: kelurahan & RW tunggal, RT boleh lebih dari satu.
    // Admin/super_admin: wilayah opsional (kosong = bisa entry semua wilayah).
    const rtIds = data.getAll('rtIds').map((value) => String(value)).filter(Boolean)
    if (role === 'kader' && rtIds.length === 0) { setError('Pilih minimal satu RT.'); return }

    const payload = {
      action: editing ? 'update' : 'create',
      id: editing?.id,
      email: `${username}@sigesit.local`,
      password: password || undefined,
      fullName: String(data.get('fullName') ?? '').trim(),
      username: username,
      nik: nik,
      phone: String(data.get('phone') ?? '').trim(),
      role: role,
      kelurahanId: role === 'kader' ? (String(data.get('kelurahanId') ?? '') || undefined) : (String(data.get('kelurahanId') ?? '') || ''),
      rwId: role === 'kader' ? (String(data.get('rwId') ?? '') || undefined) : (String(data.get('rwId') ?? '') || ''),
      // Admin/super_admin tanpa wilayah = bisa entry semua wilayah; kosongkan eksplisit.
      rtId: role === 'kader' ? rtIds[0] : (rtIds[0] ?? ''),
      rtIds: rtIds,
      isActive: data.get('isActive') === 'on',
      moduleAccess: resolveModuleAccess(role, moduleAccess),
    }

    setSubmitting(true)
    setError('')
    console.log('Sending payload to Edge Function:', payload)
    const { data: result, error: invokeError } = await invokeAdminUsers(payload)
    console.log('Edge Function response:', { result, invokeError: JSON.stringify(invokeError) })
    setSubmitting(false)
    const resultError = (result as { error?: string } | null)?.error
    const functionError = invokeError ? await getFunctionErrorMessage(invokeError) : null
    if (invokeError || resultError) { setError(resultError ?? functionError ?? 'Gagal menyimpan pengguna.'); return }
    
    if (!editing) {
      // Kredensial hanya ditampilkan sekali di sini; tidak disimpan ke database.
      // Show generated credentials
      alert(`User berhasil dibuat!\n\nUsername: ${username}\nPassword: ${password}\n\nSimpan credentials ini untuk user.`)
    }
    
    setFormOpen(false)
    setEditing(null)
    void loadUsers()
  }

  async function toggleActive(user: UserProfile) {
    if (!supabase) return
    const { error: invokeError } = await invokeAdminUsers({ action: 'update', id: user.id, isActive: !user.isActive })
    if (invokeError) { window.alert(await getFunctionErrorMessage(invokeError) ?? 'Gagal memperbarui status pengguna.'); return }
    void loadUsers()
  }

  async function removeUser(user: UserProfile) {
    if (!supabase) return
    if (user.id === currentUserId) { window.alert('Tidak dapat menghapus akun sendiri.'); return }
    if (!window.confirm(`Hapus pengguna ${user.fullName}?`)) return
    const { error: invokeError } = await invokeAdminUsers({ action: 'delete', id: user.id })
    if (invokeError) { window.alert(await getFunctionErrorMessage(invokeError) ?? 'Gagal menghapus pengguna.'); return }
    void loadUsers()
  }

  async function regeneratePassword(user: UserProfile) {
    if (!supabase) return
    if (!window.confirm(`Reset password untuk ${user.fullName}?\n\nPassword lama langsung diganti dan user wajib membuat password baru saat login berikutnya.`)) return

    const newPassword = generatePassword()
    const { error: invokeError } = await invokeAdminUsers({ action: 'update', id: user.id, password: newPassword })

    if (invokeError) {
      window.alert(await getFunctionErrorMessage(invokeError) ?? 'Gagal generate password.');
      return
    }

    // Tandai sebagai password sementara agar user wajib menggantinya saat login
    // berikutnya. Kredensial baru hanya ditampilkan sekali via alert; tidak disimpan.
    await supabase.from('profiles').update({ is_temp_password: true }).eq('id', user.id)
    void loadUsers()
    alert(`Password berhasil direset untuk ${user.fullName}!\n\nUsername: ${user.username}\nPassword sementara: ${newPassword}\n\nBerikan ke user. User akan diminta mengganti password ini saat login.`)
  }

  const rwOptions = rw.filter((item) => item.kelurahanId === selectedKelurahanId)
  const rtOptions = rt.filter((item) => item.rwId === selectedRwId)
  const keyword = searchTerm.trim().toLowerCase()
  const getKelurahanName = (kelurahanId?: string) => kelurahan.find((item) => item.id === kelurahanId)?.name ?? '-'
  const getRwName = (rwId?: string) => rw.find((item) => item.id === rwId)?.name ?? '-'
  // Kader bisa memegang banyak RT — tampilkan semua namanya.
  const getRtNames = (user: UserProfile) => {
    const ids = user.rtIds?.length ? user.rtIds : user.rtId ? [user.rtId] : []
    const names = ids.map((id) => rt.find((item) => item.id === id)?.name).filter((name): name is string => Boolean(name))
    return names.length > 0 ? names.join(', ') : '-'
  }
  const filteredUsers = users.filter((user) => {
    if (filterKelurahanId && user.kelurahanId !== filterKelurahanId) return false
    if (!keyword) return true

    const rtNameList = (user.rtIds?.length ? user.rtIds : user.rtId ? [user.rtId] : [])
      .map((id) => rt.find((item) => item.id === id)?.name)
      .filter((name): name is string => Boolean(name))
    // Tambah varian angka tanpa nol di depan agar "RW 1" cocok dengan data "01",
    // serta varian tanpa spasi ("RW1"). Setiap RT dicari satu per satu.
    const regionVariants = (label: string, name: string) => {
      const variants = [`${label} ${name}`, `${label}${name}`]
      const asNumber = Number.parseInt(name, 10)
      if (!Number.isNaN(asNumber) && String(asNumber) !== name) {
        variants.push(`${label} ${asNumber}`, `${label}${asNumber}`)
      }
      return variants
    }

    // Jika user mengetik pola "RW 1" / "RT 2" (dll.), cocokkan ANGKA persis
    // (sebagai integer, jadi "RW 1" == "RW 01"), bukan substring — agar
    // "RW 1" tidak ikut menampilkan RW 13, RW 18, dst.
    const rwRtQuery = keyword.match(/^(rw|rt)\s*(\d+)$/)
    if (rwRtQuery) {
      const label = rwRtQuery[1]
      const wanted = Number.parseInt(rwRtQuery[2], 10)
      if (label === 'rw') {
        const actual = extractRegionNumber(getRwName(user.rwId))
        return actual !== null && actual === wanted
      }
      return rtNameList.some((name) => {
        const actual = extractRegionNumber(name)
        return actual !== null && actual === wanted
      })
    }

    const searchableText = [
      user.fullName,
      user.username,
      user.nik,
      user.phone,
      user.email ?? '',
      ROLE_LABELS[user.role],
      getKelurahanName(user.kelurahanId),
      ...regionVariants('RW', getRwName(user.rwId)),
      ...rtNameList.flatMap((name) => regionVariants('RT', name)),
    ].join(' ').toLowerCase()

    return searchableText.includes(keyword)
  })
  const roleHints: Record<UserRole, string> = {
    super_admin: 'Full akses semua modul',
    admin: 'Akses dipilih per modul',
    kader: 'Entry Data + CKG & POSBINDU (wilayah sendiri)',
  }
  const adminModules = MODULES.filter((m) => m.key !== 'pengguna')

  return <section className="master-page pengguna-page">
    <div className="page-heading">
      <div><p className="eyebrow">DATA MASTER</p><h1>Pengguna Kader & Relawan</h1><p>Kelola akun kader, relawan, dan admin yang dapat mengakses SIGESIT.</p></div>
      <button className="primary" onClick={() => openForm()} type="button">+ Tambah pengguna</button>
    </div>
    {formOpen && <form className="region-form" onSubmit={submit} ref={formRef}>
      <strong>{editing ? 'Edit' : 'Tambah'} pengguna</strong>
      {error && <div className="auth-error">{error}</div>}
      <div className="region-form-fields">
        <label>Nama lengkap<input defaultValue={editing?.fullName} name="fullName" required /></label>
        <label>NIK (16 digit)<input defaultValue={editing?.nik} maxLength={16} minLength={16} name="nik" required type="text" /></label>
        <label>No. HP<input defaultValue={editing?.phone} name="phone" required type="tel" /></label>
        {editing && <label>Username<input name="username" onChange={(event) => setUsernameDraft(event.target.value)} required value={usernameDraft} /></label>}
        {editing && <label>Password baru (opsional)<input autoComplete="new-password" minLength={8} name="password" placeholder="Kosongkan jika tidak ingin mengganti" type="password" /></label>}
        <label>Kelurahan{role !== 'kader' && <small style={{ color: 'var(--muted)' }}> (opsional)</small>}<select name="kelurahanId" onChange={(event) => { setSelectedKelurahanId(event.target.value); setSelectedRwId(''); setSelectedRtIds([]) }} value={selectedKelurahanId} required={role === 'kader'}><option value="">{role === 'kader' ? 'Pilih kelurahan' : 'Semua kelurahan'}</option>{kelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>RW{role !== 'kader' && <small style={{ color: 'var(--muted)' }}> (opsional)</small>}<select disabled={!selectedKelurahanId} name="rwId" onChange={(event) => { setSelectedRwId(event.target.value); setSelectedRtIds([]) }} value={selectedRwId} required={role === 'kader'}><option value="">{role === 'kader' ? 'Pilih RW' : 'Semua RW'}</option>{rwOptions.map((item) => <option key={item.id} value={item.id}>RW {item.name}</option>)}</select></label>
        <label className="wide">
          <span>RT{role === 'kader' ? ' — boleh pilih lebih dari satu (satu RW & kelurahan sama)' : ' — opsional untuk admin/super_admin; kosongkan agar bisa entry semua RT'}</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '8px', marginTop: '8px' }}>
            {selectedRwId && rtOptions.map((item) => (
              <label className="checkbox-label" key={item.id} style={{ margin: 0 }}>
                <input
                  checked={selectedRtIds.includes(item.id)}
                  name="rtIds"
                  onChange={(event) => setSelectedRtIds((prev) => event.target.checked ? [...prev, item.id] : prev.filter((id) => id !== item.id))}
                  type="checkbox"
                  value={item.id}
                />
                <span>RT {item.name}</span>
              </label>
            ))}
            {!selectedRwId && <small style={{ color: 'var(--muted)', fontSize: '12px' }}>Pilih RW terlebih dahulu</small>}
            {selectedRwId && rtOptions.length === 0 && <small style={{ color: 'var(--muted)', fontSize: '12px' }}>Belum ada RT di RW ini</small>}
          </div>
        </label>
        <label>Status<select defaultValue={editing?.isActive === false ? 'off' : 'on'} name="isActive"><option value="on">Aktif</option><option value="off">Nonaktif</option></select></label>
        <div className="role-field wide">
          <span className="field-title">Level akses pengguna</span>
          <div className="role-picker">
            {(['super_admin', 'admin', 'kader'] as UserRole[]).map((r) => (
              <button className={role === r ? 'role-option active' : 'role-option'} key={r} onClick={() => changeRole(r)} type="button">
                <strong>{ROLE_LABELS[r]}</strong>
                <small>{roleHints[r]}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="module-access wide">
          <span className="field-title">Akses modul</span>
          {role === 'super_admin' && <p className="access-note">Super Admin mendapat <strong>full akses</strong> ke semua modul dan fitur tanpa batasan.</p>}
          {role === 'kader' && <p className="access-note">Kader selalu mengakses modul <strong>Entry Data</strong> dan <strong>CKG & POSBINDU</strong>, dan hanya melihat data milik sendiri. Wilayah: <strong>1 kelurahan &amp; 1 RW</strong>, dengan <strong>satu atau lebih RT</strong> dalam RW tersebut (seperti Entry Data).</p>}
          {role === 'admin' && <div className="module-grid">
            {adminModules.map((m) => (
              <label className="checkbox-label" key={m.key}>
                <input
                  checked={moduleAccess[m.key]}
                  onChange={(e) => {
                    const next = { ...moduleAccess, [m.key]: e.target.checked } as ModuleAccess
                    // Master Posyandu adalah bagian dari modul CKG & POSBINDU:
                    // memberi akses master otomatis menyalakan modul utamanya.
                    if (m.key === 'posyandu_master' && e.target.checked) next.posyandu = true
                    setModuleAccess(next)
                  }}
                  type="checkbox"
                />
                <span>{m.icon} {m.label}</span>
              </label>
            ))}
          </div>}
          {role === 'admin' && <p className="access-note" style={{ marginTop: '8px' }}>
            Centang <strong>CKG & POSBINDU</strong> untuk memakai modul pemeriksaan.
            <strong> Master Posyandu</strong> adalah akses <strong>terpisah</strong> — tanpa dicentang, admin hanya dapat melihat daftar pemeriksaan, bukan mengelola daftar nama posyandu.
          </p>}
        </div>
        {!editing && <div className="generated-info wide">
          <p><strong>Username:</strong> Akan digenerate otomatis (5 digit terakhir NIK + 3 huruf unik)</p>
          <p><strong>Password:</strong> Akan digenerate otomatis (12 karakter) dan ditampilkan setelah pengguna dibuat</p>
        </div>}
        {editing && <div className="generated-info wide">
          <p><strong>Email:</strong> otomatis mengikuti username → <strong>{usernameDraft.trim() || '…'}@sigesit.local</strong></p>
          <p><strong>Password:</strong> isi hanya jika ingin mengganti password; kosongkan untuk mempertahankan password lama.</p>
        </div>}
      </div>
      <div className="form-actions"><button className="secondary" onClick={() => setFormOpen(false)} type="button">Kembali</button><button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan…' : 'Simpan'}</button></div>
    </form>}
    <div className="user-list-head">
      <div className="user-toolbar">
        <label>
          <span>Filter Kelurahan</span>
          <select onChange={(event) => setFilterKelurahanId(event.target.value)} value={filterKelurahanId}>
            <option value="">Semua kelurahan</option>
            {kelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label>
          <span>Pencarian bebas</span>
          <input
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Cari nama, username, NIK, HP, email, RW, RT..."
            type="search"
            value={searchTerm}
          />
        </label>
      </div>
      <p className="user-toolbar-summary">Menampilkan {filteredUsers.length} dari {users.length} pengguna</p>
      <div className="user-col-head" aria-hidden="true">
        <span>Pengguna</span>
        <span>Aksi</span>
      </div>
    </div>
    <div className="region-list">
      {error && <div className="error-message" style={{ marginBottom: '16px' }}>{error}</div>}
      {loading ? <div className="empty-state"><span>♙</span><h2>Memuat data pengguna…</h2></div> : users.length === 0 ? <div className="empty-state"><span>♙</span><h2>Belum ada pengguna</h2><p>Tambahkan akun kader atau admin untuk mulai mengelola akses.</p></div> : filteredUsers.length === 0 ? <div className="empty-state"><span>⌕</span><h2>Pengguna tidak ditemukan</h2><p>Ubah filter kelurahan atau kata kunci pencarian.</p></div> : filteredUsers.map((user) => <article className="region-row user-row" key={user.id}>
        <div className="user-main">
          <div className="user-title">
            <strong>{user.fullName}</strong>
            <span className={`role-badge role-${user.role}`}>{ROLE_LABELS[user.role]}</span>
            {!user.isActive && <span className="role-badge inactive">Nonaktif</span>}
          </div>
          <small>
            Username: {user.username}
            {` · No. Telp: ${user.phone || '-'}`}
            {user.email && ` · ${user.email}`}
          </small>
          <small className="user-region">
            {user.role !== 'kader' && !user.kelurahanId
              ? 'Wilayah: Semua kelurahan/RW/RT'
              : <>Kelurahan: {getKelurahanName(user.kelurahanId)} · RW {getRwName(user.rwId)} · RT {getRtNames(user)}</>}
          </small>
          <div className="module-badges">
            {user.role === 'super_admin'
              ? <span className="module-badge full">Full akses semua modul</span>
              : MODULES.filter((m) => user.moduleAccess[m.key]).map((m) => <span className="module-badge" key={m.key}>{m.icon} {m.label}</span>)}
          </div>
        </div>
        <div className="row-actions">
          <button className="edit-button btn-edit" onClick={() => openForm(user)} type="button">Edit</button>
          <button className="secondary btn-reset" onClick={() => regeneratePassword(user)} type="button">Reset Password</button>
          <button className="secondary" onClick={() => toggleActive(user)} type="button">{user.isActive ? 'Nonaktifkan' : 'Aktifkan'}</button>
          <button className="delete-button btn-delete" onClick={() => removeUser(user)} type="button">Hapus</button>
        </div>
      </article>)}
    </div>
  </section>
}

function PanganPage({ profile, kelurahan, rw, rt, foodInspections, setFoodInspections }: {
  profile: UserProfile | null;
  kelurahan: Region[];
  rw: Region[];
  rt: Region[];
  foodInspections: FoodInspectionResult[];
  setFoodInspections: (inspections: FoodInspectionResult[]) => void;
}) {
  const inspections = foodInspections
  const setInspections = setFoodInspections
  const [loading, setLoading] = useState(true)
  const [groupTppList, setGroupTppList] = useState<GroupTpp[]>([])
  const [formOpen, setFormOpen] = useState(false)
  const [filterKelurahanId, setFilterKelurahanId] = useState('')
  const [filterStart, setFilterStart] = useState(defaultFilterStart)
  const [filterEnd, setFilterEnd] = useState(defaultFilterEnd)
  const [searchKeyword, setSearchKeyword] = useState('')
  const [editing, setEditing] = useState<FoodInspectionResult | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [formData, setFormData] = useState<{
    entryDate: string
    jenisTppId: string
    kelurahanId: string
    rwId: string
    rtId: string
    address: string
    penanggungJawab: string
    phone: string
    hasilIkl: 'MMS' | 'TMS' | ''
    samples: FoodInspectionSample[]
  }>({
    entryDate: new Date().toISOString().split('T')[0],
    jenisTppId: '',
    kelurahanId: profile?.kelurahanId || kelurahan[0]?.id || '',
    rwId: '',
    rtId: '',
    address: '',
    penanggungJawab: profile?.fullName || '',
    phone: profile?.phone || '',
    hasilIkl: '',
    samples: [emptySample()],
  })

  const rwOptions = rw.filter((item) => !formData.kelurahanId || item.kelurahanId === formData.kelurahanId)
  const rtOptions = rt.filter((item) => !formData.rwId || item.rwId === formData.rwId)

  function emptySample(): FoodInspectionSample {
    return { nama_makanan: '', boraks: '', formalin: '', rodaminB: '', metanilYellow: '', eColi: '', remarks: '' }
  }

  function updateSample(idx: number, patch: Partial<FoodInspectionSample>) {
    setFormData((prev) => ({
      ...prev,
      samples: prev.samples.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }))
  }

  function addSample() {
    setFormData((prev) => ({ ...prev, samples: [...prev.samples, emptySample()] }))
  }

  function removeSample(idx: number) {
    if (formData.samples.length <= 1) return
    setFormData((prev) => ({ ...prev, samples: prev.samples.filter((_, i) => i !== idx) }))
  }

  async function loadInspections() {
    if (!supabase || !profile) { setLoading(false); return }
    setLoading(true)
    try {
      const data = await fetchAllRows(
        'food_inspection_results',
        '*',
        (q) => (profile.role === 'kader' ? q.eq('officer_id', profile.id) : q),
        { column: 'entry_date' },
      )
      setInspections(!data || data.length === 0 ? [] : (data as FoodInspectionResultRow[]).map(mapFoodInspectionRow))
    } catch (err) {
      setError(`Terjadi kesalahan: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  async function loadGroupTpp() {
    if (!supabase) { setGroupTppList([]); return }
    try {
      const { data, error: loadError } = await supabase.from('group_tpp').select('id, name').order('name')
      if (loadError) { console.error('Error loading group_tpp:', loadError.message); return }
      if (data) setGroupTppList(data as GroupTpp[])
    } catch (err) {
      console.error('Unexpected error loading group_tpp:', err)
    }
  }

  useEffect(() => { void loadGroupTpp() }, [])
  useEffect(() => { if (profile) void loadInspections() }, [profile])

  // Default kelurahan form bisa basi (id dummy pra-load) bila daftar wilayah
  // tiba belakangan. Selaraskan ke data terbaru selama form tambah baru dibuka.
  useEffect(() => {
    if (formOpen && editing) return
    setFormData((prev) => {
      if (prev.kelurahanId && kelurahan.some((k) => k.id === prev.kelurahanId)) return prev
      const def = profile?.kelurahanId && kelurahan.some((k) => k.id === profile.kelurahanId)
        ? profile.kelurahanId
        : (kelurahan[0]?.id || '')
      if (def === prev.kelurahanId) return prev
      return { ...prev, kelurahanId: def, rwId: '', rtId: '' }
    })
  }, [kelurahan, profile?.kelurahanId, formOpen, editing])

  function openForm(inspection?: FoodInspectionResult) {
    setEditing(inspection ?? null)
    setError('')
    if (inspection) {
      setFormData({
        entryDate: inspection.entryDate,
        jenisTppId: inspection.jenisTppId || '',
        kelurahanId: inspection.kelurahanId || kelurahan[0]?.id || '',
        rwId: inspection.rwId || '',
        rtId: inspection.rtId || '',
        address: inspection.address || '',
        penanggungJawab: inspection.penanggungJawab || '',
        phone: inspection.phone || '',
        hasilIkl: inspection.hasilIkl,
        samples: inspection.samples.length > 0 ? inspection.samples : [emptySample()],
      })
    } else {
      setFormData({
        entryDate: new Date().toISOString().split('T')[0],
        jenisTppId: '',
        kelurahanId: profile?.kelurahanId || kelurahan[0]?.id || '',
        rwId: '',
        rtId: '',
        address: '',
        penanggungJawab: profile?.fullName || '',
        phone: profile?.phone || '',
        hasilIkl: '',
        samples: [emptySample()],
      })
    }
    setFormOpen(true)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !profile) return
    setSubmitting(true)
    setError('')
    if (!formData.entryDate) { setError('Tanggal harus diisi'); setSubmitting(false); return }
    const dayName = new Date(formData.entryDate).toLocaleDateString('id-ID', { weekday: 'long' })
    const samplesPayload = formData.samples.map((s) => ({
      jenis_makanan: s.nama_makanan,
      boraks: s.boraks,
      formalin: s.formalin,
      rodamin_b: s.rodaminB,
      metanil_yellow: s.metanilYellow,
      e_coli: s.eColi,
      keterangan: s.remarks,
    }))
    const payload: any = {
      entry_date: formData.entryDate,
      entry_day: dayName,
      jenis_tpp_id: formData.jenisTppId || null,
      kelurahan_id: formData.kelurahanId || null,
      rw_id: formData.rwId || null,
      rt_id: formData.rtId || null,
      address: formData.address || null,
      penanggung_jawab: formData.penanggungJawab || null,
      phone: formData.phone || null,
      hasil_ikl: formData.hasilIkl || null,
      // Kolom legacy untuk kompatibilitas: isi dari sampel pertama agar tidak NULL.
      e_coli_result: formData.samples[0]?.eColi || null,
      samples: samplesPayload,
    }
    // officer_id hanya di-set saat insert; saat edit pertahankan pemilik asli.
    if (!editing) payload.officer_id = profile.id
    try {
      let result
      if (editing) {
        result = await supabase.from('food_inspection_results').update(payload).eq('id', editing.id)
      } else {
        result = await supabase.from('food_inspection_results').insert(payload)
      }
      if (result.error) throw result.error
      setFormOpen(false)
      setEditing(null)
      void loadInspections()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan hasil pemeriksaan')
    } finally {
      setSubmitting(false)
    }
  }

  async function remove(item: FoodInspectionResult) {
    if (!window.confirm(`Hapus hasil pemeriksaan tanggal ${item.entryDate}?`)) return
    if (!supabase) return
    const { error: delError } = await supabase.from('food_inspection_results').delete().eq('id', item.id)
    if (delError) { window.alert(`Gagal menghapus hasil pemeriksaan: ${delError.message}`); return }
    void loadInspections()
  }

  function exportExcel() {
    if (filtered.length === 0) { window.alert('Tidak ada data hasil pemeriksaan untuk diexport.'); return }
    const header = ['No', 'Tanggal', 'Hari', 'Jenis TPP', 'Kelurahan', 'RW', 'RT', 'Alamat', 'Penanggung Jawab', 'Phone', 'Hasil IKL', 'Nama Sampel', 'Boraks', 'Formalin', 'Rodamin B', 'Metanil Yellow', 'E-coli', 'Keterangan', 'Status']
    const rows: (string | number | null)[][] = []
    filtered.forEach((item, idx) => {
      const tppName = item.jenisTppId ? groupTppList.find((g) => g.id === item.jenisTppId)?.name : undefined
      const kelName = item.kelurahanId ? kelurahan.find((k) => k.id === item.kelurahanId)?.name : undefined
      const rwName = item.rwId ? rw.find((r) => r.id === item.rwId)?.name : undefined
      const rtName = item.rtId ? rt.find((r) => r.id === item.rtId)?.name : undefined
      if (item.samples.length === 0) {
        rows.push([idx + 1, item.entryDate, item.entryDay ?? null, tppName ?? null, kelName ?? null, rwName ?? null, rtName ?? null, item.address ?? null, item.penanggungJawab ?? null, item.phone ?? null, item.hasilIkl || null, null, null, null, null, null, null, null, item.overallStatus ?? null])
      } else {
        item.samples.forEach((s) => {
          rows.push([idx + 1, item.entryDate, item.entryDay ?? null, tppName ?? null, kelName ?? null, rwName ?? null, rtName ?? null, item.address ?? null, item.penanggungJawab ?? null, item.phone ?? null, item.hasilIkl || null, s.nama_makanan || null, s.boraks || null, s.formalin || null, s.rodaminB || null, s.metanilYellow || null, s.eColi || null, s.remarks || null, item.overallStatus ?? null])
        })
      }
    })
    const today = new Date().toISOString().slice(0, 10)
    exportToExcel({ fileName: `hasil_pangan_${today}.xlsx`, sheetName: 'Hasil Pangan/Makanan', header, rows })
  }

  const filtered = inspections.filter((item) => {
    if (filterKelurahanId && item.kelurahanId !== filterKelurahanId) return false
    // Pencarian bebas: saat kata kunci diisi, rentang tanggal DIABAIKAN.
    const hasKeyword = searchKeyword.trim().length > 0
    if (!hasKeyword && !inISODateRange(item.entryDate, filterStart, filterEnd)) return false
    if (hasKeyword) {
      const kw = searchKeyword.toLowerCase()
      const tppName = item.jenisTppId ? groupTppList.find((g) => g.id === item.jenisTppId)?.name : undefined
      const inHeader = (item.penanggungJawab || '').toLowerCase().includes(kw)
        || (item.phone || '').toLowerCase().includes(kw)
        || (item.address || '').toLowerCase().includes(kw)
        || (tppName || '').toLowerCase().includes(kw)
      const inSamples = item.samples.some((s) => (s.nama_makanan || '').toLowerCase().includes(kw) || (s.remarks || '').toLowerCase().includes(kw))
      if (!inHeader && !inSamples) return false
    }
    return true
  })

  if (loading) return <section className="master-page"><div className="empty-state"><span>🍱</span><h2>Memuat data hasil pemeriksaan pangan…</h2></div></section>

  return <section className="master-page">
    <div className="page-heading">
      <div><p className="eyebrow">PEMERIKSAAN</p><h1>Hasil Pemeriksaan Pangan/Makanan</h1><p>Kelola hasil pemeriksaan pangan/makanan (Boraks, Formalin, Rodamin B, Metanil Yellow, E-coli).</p></div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <button className="secondary" onClick={exportExcel} type="button" disabled={filtered.length === 0}>Export Excel</button>
        <button className="primary" onClick={() => openForm()} type="button">+ Tambah Hasil</button>
      </div>
    </div>

    {formOpen && <form className="entry-form compact-form" onSubmit={save}>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PEMERIKSAAN</p>
          <h1>{editing ? 'Edit' : 'Tambah'} Hasil Pemeriksaan Pangan</h1>
          <p>Isi data pemeriksaan pangan/makanan dan tiap sampel makanan.</p>
        </div>
      </div>
      {error && <div className="error-message">{error}</div>}

      <section className="form-section">
        <h2>Informasi Pemeriksaan</h2>
        <div className="form-grid">
          <label>Tanggal<input type="date" value={formData.entryDate} onChange={(e) => setFormData({ ...formData, entryDate: e.target.value })} required /></label>
          <label>Hasil IKL
            <select value={formData.hasilIkl} onChange={(e) => setFormData({ ...formData, hasilIkl: e.target.value as 'MMS' | 'TMS' | '' })}>
              <option value="">Belum diperiksa</option>
              <option value="MMS">MMS</option>
              <option value="TMS">TMS</option>
            </select>
          </label>
          <label>Jenis TPP
            <select value={formData.jenisTppId} onChange={(e) => setFormData({ ...formData, jenisTppId: e.target.value })}>
              <option value="">Pilih jenis TPP</option>
              {groupTppList.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </label>
          <label>Kelurahan
            <select value={formData.kelurahanId} onChange={(e) => setFormData({ ...formData, kelurahanId: e.target.value, rwId: '', rtId: '' })} required>
              <option value="">Pilih kelurahan</option>
              {kelurahan.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
            </select>
          </label>
          <label>RW
            <select value={formData.rwId} onChange={(e) => setFormData({ ...formData, rwId: e.target.value, rtId: '' })} disabled={!formData.kelurahanId}>
              <option value="">Pilih RW</option>
              {rwOptions.map((r) => <option key={r.id} value={r.id}>RW {r.name}</option>)}
            </select>
          </label>
          <label>RT
            <select value={formData.rtId} onChange={(e) => setFormData({ ...formData, rtId: e.target.value })} disabled={!formData.rwId}>
              <option value="">Pilih RT</option>
              {rtOptions.map((r) => <option key={r.id} value={r.id}>RT {r.name}</option>)}
            </select>
          </label>
          <label>Alamat<textarea className="notes-textarea" style={{ width: '100%', minHeight: '60px', height: '60px' }} value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} rows={2} placeholder="Alamat lokasi pemeriksaan..." /></label>
          <label>Penanggung Jawab<input value={formData.penanggungJawab} onChange={(e) => setFormData({ ...formData, penanggungJawab: e.target.value })} placeholder="Nama penanggung jawab" /></label>
          <label>Phone<input type="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} placeholder="Nomor HP" /></label>
        </div>
      </section>

      <section className="form-section">
        <h2>Sampel Makanan</h2>
        {formData.samples.map((s, idx) => (
          <div key={idx} className="form-grid" style={{ marginBottom: idx === formData.samples.length - 1 ? '8px' : '16px' }}>
            <label><span className="entry-no">{idx + 1}.</span> Nama Sampel (Pangan/Air/dan sejenisnya)<input value={s.nama_makanan} onChange={(e) => updateSample(idx, { nama_makanan: e.target.value })} placeholder="Nama sampel pangan/air/dan sejenisnya" /></label>
            <label>Boraks
              <select value={s.boraks} onChange={(e) => updateSample(idx, { boraks: e.target.value as 'Positif' | 'Negatif' | '' })}>
                <option value="">-</option>
                <option value="Positif">Positif</option>
                <option value="Negatif">Negatif</option>
              </select>
            </label>
            <label>Formalin
              <select value={s.formalin} onChange={(e) => updateSample(idx, { formalin: e.target.value as 'Positif' | 'Negatif' | '' })}>
                <option value="">-</option>
                <option value="Positif">Positif</option>
                <option value="Negatif">Negatif</option>
              </select>
            </label>
            <label>Rodamin B
              <select value={s.rodaminB} onChange={(e) => updateSample(idx, { rodaminB: e.target.value as 'Positif' | 'Negatif' | '' })}>
                <option value="">-</option>
                <option value="Positif">Positif</option>
                <option value="Negatif">Negatif</option>
              </select>
            </label>
            <label>Metanil Yellow
              <select value={s.metanilYellow} onChange={(e) => updateSample(idx, { metanilYellow: e.target.value as 'Positif' | 'Negatif' | '' })}>
                <option value="">-</option>
                <option value="Positif">Positif</option>
                <option value="Negatif">Negatif</option>
              </select>
            </label>
            <label>E-coli
              <select value={s.eColi} onChange={(e) => updateSample(idx, { eColi: e.target.value as 'Positif' | 'Negatif' | '' })}>
                <option value="">-</option>
                <option value="Positif">Positif</option>
                <option value="Negatif">Negatif</option>
              </select>
            </label>
            <label>Keterangan<textarea className="notes-textarea" style={{ width: '100%', minHeight: '60px', height: '60px' }} value={s.remarks} onChange={(e) => updateSample(idx, { remarks: e.target.value })} rows={2} placeholder="Keterangan sampel..." /></label>
          </div>
        ))}
        <div style={{ marginTop: '8px' }}>
          <button className="text-button" onClick={addSample} type="button">+ Tambah Sampel</button>
          {formData.samples.length > 1 && <button className="text-button" onClick={() => removeSample(formData.samples.length - 1)} type="button">Hapus Sampel Terakhir</button>}
        </div>
      </section>

      <div className="form-actions" style={{ marginTop: '16px' }}>
        <button className="secondary" onClick={() => setFormOpen(false)} type="button">Kembali</button>
        <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan...' : 'Simpan'}</button>
      </div>
    </form>}

    {!formOpen && inspections.length === 0 && <div className="empty-state"><span>🍱</span><h2>Belum ada data hasil pemeriksaan pangan/makanan</h2><p>Klik tombol di atas untuk menambahkan hasil pemeriksaan baru.</p></div>}

    {!formOpen && inspections.length > 0 && (
      <>
        {/* Filter ringkas, sama dengan modul Uji Air & Uji Udara */}
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Pencarian
              <input type="text" value={searchKeyword} onChange={(e) => setSearchKeyword(e.target.value)} placeholder="Nama sampel / penanggung jawab..." />
            </label>
            <label>Filter Kelurahan
              <select value={filterKelurahanId} onChange={(e) => { setFilterKelurahanId(e.target.value) }}>
                <option value="">Semua Kelurahan</option>
                {kelurahan.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
              </select>
            </label>
            <label>Tanggal Awal
              <input type="date" value={filterStart} onChange={(e) => setFilterStart(e.target.value)} />
            </label>
            <label>Tanggal Akhir
              <input type="date" value={filterEnd} onChange={(e) => setFilterEnd(e.target.value)} min={filterStart || undefined} />
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {filtered.length} dari {inspections.length} data
                {searchKeyword.trim() && <span style={{ color: '#b45309', fontWeight: 700 }}> · pencarian mengabaikan rentang tanggal</span>}
              </span>
              <button className="secondary" type="button" onClick={() => { setFilterKelurahanId(''); setFilterStart(defaultFilterStart()); setFilterEnd(defaultFilterEnd()); setSearchKeyword('') }}>Reset Filter</button>
            </div>
          </div>
        </div>
        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>No</th><th>Tanggal</th><th>Jenis TPP</th><th>Lokasi</th><th>Penanggung Jawab</th><th>Hasil IKL</th><th>Sampel & Hasil</th><th>Status</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada data yang cocok dengan pencarian/filter yang aktif. Ubah kata kunci atau tanggal, atau klik Reset Filter.</td></tr>
              )}
              {filtered.map((item, idx) => {
                const kelName = item.kelurahanId ? kelurahan.find((k) => k.id === item.kelurahanId)?.name : undefined
                const rwName = item.rwId ? rw.find((r) => r.id === item.rwId)?.name : undefined
                const rtName = item.rtId ? rt.find((r) => r.id === item.rtId)?.name : undefined
                const tppName = item.jenisTppId ? groupTppList.find((g) => g.id === item.jenisTppId)?.name : undefined
                const lokasiCell = [kelName, rwName, rtName].filter(Boolean).join(' / ') || '-'
                const foodSamples = item.samples.length === 0 ? (
                  <span className="food-sample-empty">Tidak ada sampel</span>
                ) : (
                  <div className="food-sample-list">
                    {item.samples.map((sample, sampleIndex) => (
                      <div className="food-sample-item" key={`${item.id}-sample-${sampleIndex}`}>
                        <div className="food-sample-name">
                          <strong>{sampleIndex + 1}. {sample.nama_makanan || 'Tanpa nama'}</strong>
                        </div>
                        <div className="food-sample-results">
                          <span className={sample.boraks === 'Positif' ? 'food-sample-result positive' : sample.boraks === 'Negatif' ? 'food-sample-result negative' : 'food-sample-result'}>Boraks: {sample.boraks || '-'}</span>
                          <span className={sample.formalin === 'Positif' ? 'food-sample-result positive' : sample.formalin === 'Negatif' ? 'food-sample-result negative' : 'food-sample-result'}>Formalin: {sample.formalin || '-'}</span>
                          <span className={sample.rodaminB === 'Positif' ? 'food-sample-result positive' : sample.rodaminB === 'Negatif' ? 'food-sample-result negative' : 'food-sample-result'}>Rodamin B: {sample.rodaminB || '-'}</span>
                          <span className={sample.metanilYellow === 'Positif' ? 'food-sample-result positive' : sample.metanilYellow === 'Negatif' ? 'food-sample-result negative' : 'food-sample-result'}>Metanil Yellow: {sample.metanilYellow || '-'}</span>
                          <span className={sample.eColi === 'Positif' ? 'food-sample-result positive' : sample.eColi === 'Negatif' ? 'food-sample-result negative' : 'food-sample-result'}>E-coli: {sample.eColi || '-'}</span>
                        </div>
                        {sample.remarks && <div className="food-sample-remarks">Keterangan: {sample.remarks}</div>}
                      </div>
                    ))}
                  </div>
                )
                return (
                  <tr key={item.id}>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}> {idx + 1}</td>
                    <td>{item.entryDate}</td>
                    <td>{tppName || '-'}</td>
                    <td>{lokasiCell}</td>
                    <td>{item.penanggungJawab || '-'}</td>
                    <td>{item.hasilIkl || '-'}</td>
                    <td>{foodSamples}</td>
                    <td><span style={{ color: item.overallStatus === 'Lulus' ? '#16a34a' : '#b91c1c', fontWeight: 600 }}>{item.overallStatus || '-'}</span></td>
                    <td>
                      <div className="entry-actions">
                        <button className="text-button btn-edit" onClick={() => openForm(item)} type="button">Edit</button>
                        <button className="text-button btn-delete" onClick={() => remove(item)} type="button">Hapus</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </>
    )}
  </section>
}

function GroupTppPage() {
  const [groupTppList, setGroupTppList] = useState<GroupTpp[]>([])
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<GroupTpp | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [searchKeyword, setSearchKeyword] = useState('')

  const [formData, setFormData] = useState({
    name: '',
  })

  const filteredList = groupTppList.filter(item =>
    item.name.toLowerCase().includes(searchKeyword.toLowerCase())
  )

  async function loadGroupTpp() {
    if (!supabase) { setGroupTppList([]); setLoading(false); return }
    setLoading(true)
    try {
      const { data, error: loadError } = await supabase.from('group_tpp').select('*').order('name')
      if (loadError) {
        console.error('Error loading group_tpp:', loadError.message)
        setError(`Gagal memuat data: ${loadError.message}`)
        setLoading(false)
        return
      }
      if (data) {
        setGroupTppList(data as GroupTpp[])
      }
    } catch (err) {
      console.error('Unexpected error loading group_tpp:', err)
      setError(`Terjadi kesalahan: ${err instanceof Error ? err.message : 'Unknown error'}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadGroupTpp() }, [])

  function openForm(item?: GroupTpp) {
    setEditing(item ?? null)
    setFormData(item ? { name: item.name } : { name: '' })
    setFormOpen(true)
    setError('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setSubmitting(true)
    setError('')

    try {
      if (editing) {
        const { error } = await supabase
          .from('group_tpp')
          .update({ name: formData.name })
          .eq('id', editing.id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('group_tpp')
          .insert({ name: formData.name })
        if (error) throw error
      }
      setFormOpen(false)
      setEditing(null)
      setFormData({ name: '' })
      await loadGroupTpp()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data')
    } finally {
      setSubmitting(false)
    }
  }

  async function remove(item: GroupTpp) {
    if (!window.confirm(`Yakin ingin menghapus "${item.name}"?`)) return
    if (!supabase) return
    try {
      const { error } = await supabase.from('group_tpp').delete().eq('id', item.id)
      if (error) throw error
      await loadGroupTpp()
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Gagal menghapus data')
    }
  }

  return (
    <section className="module-page">
      <header className="module-header">
        <div>
          <h2>Group / Jenis TPP</h2>
          <p>Kelola data group atau jenis TPP.</p>
        </div>
        <button className="primary" onClick={() => openForm()} type="button">+ Tambah Group/Jenis</button>
      </header>

      {formOpen && (
        <form className="form-card" onSubmit={handleSubmit}>
          <h3>{editing ? 'Edit Group/Jenis TPP' : 'Tambah Group/Jenis TPP'}</h3>
          {error && <div className="form-error">{error}</div>}
          <label>
            Nama Group/Jenis TPP
            <input
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </label>
          <div className="form-actions">
            <button className="secondary" onClick={() => setFormOpen(false)} type="button">Batal</button>
            <button className="primary" disabled={submitting} type="submit">
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      )}

      {!formOpen && groupTppList.length > 0 && (
        <div className="form-section" style={{ padding: '16px', marginBottom: '20px' }}>
          <div className="filter-grid cols-2" style={{ gap: '16px', margin: 0 }}>
            <label>Pencarian
              <input type="text" value={searchKeyword} onChange={(e) => setSearchKeyword(e.target.value)} placeholder="Cari nama group/jenis..." />
            </label>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button className="secondary" onClick={() => { setSearchKeyword('') }} style={{ width: '100%' }}>Reset Pencarian</button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="loading-state">Memuat data...</div>
      ) : filteredList.length === 0 ? (
        <div className="empty-state">
          <span>📋</span>
          <h2>Belum ada data Group/Jenis TPP</h2>
          <p>Klik tombol di atas untuk menambahkan data baru.</p>
        </div>
      ) : (
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ textAlign: 'center', width: '50px' }}>#</th>
                <th>Nama Group/Jenis TPP</th>
                <th style={{ width: '150px' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredList.map((item, idx) => (
                <tr key={item.id}>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{idx + 1}</td>
                  <td>{item.name}</td>
                  <td>
                    <div className="entry-actions">
                      <button className="text-button btn-edit" onClick={() => openForm(item)} type="button">Edit</button>
                      <button className="text-button btn-delete" onClick={() => remove(item)} type="button">Hapus</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

// ==================== Modul Pendataan & Pemeriksaan Kesehatan Posyandu ====================
const POSYANDU_WILAYAH = ['Padasuka', 'Setiamanah']

const POSYANDU_PARTICIPANT_COLUMNS = ['nik', 'full_name', 'kk_number', 'birth_date', 'phone', 'address', 'gender', 'education_level', 'occupation', 'blood_type', 'kelurahan_id', 'rw_id', 'rt_id', 'posyandu_id'] as const

// Pilihan dropdown form CKG & POSBINDU (single-select, nilai awal kosong).
const POSYANDU_PATIENT_TARGET_OPTIONS = ['Baru', 'Lama'] as const
const POSYANDU_GENDER_OPTIONS = ['Laki-Laki', 'Perempuan'] as const
const POSYANDU_EDUCATION_OPTIONS = ['SD/Sederajat', 'SMP/Sederajat', 'SMA/SMK/Sederajat', 'D1', 'D3', 'D4', 'S1', 'S2', 'S3', '> S3'] as const
const POSYANDU_OCCUPATION_OPTIONS = ['Belum Bekerja', 'Buruh', 'Dokter/Bidan', 'Dosen/Guru', 'Ibu Rumah Tangga', 'Karyawan/Pegawai', 'Pedagang/Wiraswasta', 'Pelajar', 'Pengemudi', 'Pensiunan', 'PNS', 'TNI/POLRI', 'BUMN', 'Lainnya'] as const
const POSYANDU_BLOOD_TYPE_OPTIONS = ['A', 'B', 'O', 'AB'] as const
const POSYANDU_PTM_HISTORY_OPTIONS = ['Benjolan Abnormal Pada Payudara', 'Kolesterol Tinggi', 'Hipertensi', 'Asma', 'Diabetes', 'Kanker', 'Jantung', 'Stroke'] as const
const POSYANDU_GLASSES_TYPE_OPTIONS = ['Plus', 'Minus', 'Silindris', 'Progresif', 'Minus + Silindris'] as const
const POSYANDU_ELDERLY_SCREENING_OPTIONS = ['DBN', 'Rujuk', 'Tidak Dilakukan Pemeriksaan'] as const
const POSYANDU_INDEPENDENCE_LABELS: Record<string, string> = {
  A: 'A - Mandiri',
  B: 'B - Ketergantungan',
  C: 'C - Ketergantungan Total',
  D: 'D - Bukan Lansia (< 60 Tahun)',
}

const POSYANDU_EXAM_COLUMNS = [
  'participant_id', 'exam_date', 'wilayah', 'posyandu_id', 'kelurahan_id', 'rw_id', 'rt_id', 'address',
  'patient_target', 'age_years', 'age_months', 'age_days',
  'weight_kg', 'height_cm', 'waist_cm', 'arm_cm', 'bp_sistolik', 'bp_diastolik',
  'blood_sugar_type', 'blood_sugar_note', 'blood_sugar_result', 'cholesterol', 'uric_acid',
  'marital_status', 'is_pregnant', 'pregnancy_plan', 'kb_usage', 'kb_note',
  'smoking_status', 'cigarettes_per_day', 'cigarette_type', 'household_smoker', 'smoking_location',
  'cough_history', 'high_cholesterol', 'leprosy', 'leprosy_note', 'skin_disease', 'skin_disease_note',
  'new_tb', 'new_tb_note',
  'ptm_family_history', 'ptm_self_history',
  'excess_sugar', 'excess_salt', 'excess_fat', 'low_fruit_veg', 'alcohol_consumption',
  'uses_glasses', 'glasses_type', 'glasses_power',
  'hearing_left', 'hearing_right', 'education_given',
  'independence_level', 'elderly_screening_result',
  'physical_activities', 'walking', 'walking_freq', 'walking_note',
  'exercise', 'exercise_types', 'exercise_days', 'exercise_note',
  'dental_caries', 'caries_count', 'caries_note', 'missing_teeth', 'missing_count', 'missing_note',
  'loose_teeth', 'loose_count', 'loose_note',
] as const

// Kolom bertipe angka: dikirim sebagai number (atau null bila kosong) agar
// PostgREST tidak menolak string untuk kolom numeric/integer.
const POSYANDU_NUMERIC_COLUMNS = [
  'weight_kg', 'height_cm', 'waist_cm', 'arm_cm', 'bp_sistolik', 'bp_diastolik', 'blood_sugar_result',
  'cholesterol', 'uric_acid', 'cigarettes_per_day', 'walking_freq', 'exercise_days',
  'caries_count', 'missing_count', 'loose_count',
  'age_years', 'age_months', 'age_days', 'glasses_power',
] as const

const POSYANDU_ACTIVITY_ITEMS = [
  { code: 'memasak', label: 'Memasak' },
  { code: 'mencuci', label: 'Mencuci' },
  { code: 'mengasuh', label: 'Mengasuh Anak' },
  { code: 'beban', label: 'Mengangkat Beban' },
]

const POSYANDU_EXERCISE_TYPES = ['Senam Aerobik', 'Sepak Bola', 'Bersepeda', 'Berenang']

// Navigasi bagian pada form pemeriksaan — dipakai untuk lompat antar-seksi
// dan menyorot seksi yang sedang terlihat di layar.
const POSYANDU_FORM_SECTIONS = [
  { id: 'identitas', number: 1, label: 'Identitas' },
  { id: 'pemeriksaan', number: 2, label: 'Pemeriksaan' },
  { id: 'perkawinan', number: 3, label: 'Kawin & Hamil' },
  { id: 'merokok', number: 4, label: 'Merokok' },
  { id: 'penyakit', number: 5, label: 'Penyakit' },
  { id: 'aktivitas', number: 6, label: 'Aktivitas Fisik' },
  { id: 'jalan-kaki', number: 7, label: 'Jalan Kaki' },
  { id: 'olahraga', number: 8, label: 'Olahraga' },
  { id: 'gigi', number: 9, label: 'Gigi' },
  { id: 'pola-hidup', number: 10, label: 'Pola Hidup' },
  { id: 'penglihatan', number: 11, label: 'Penglihatan' },
  { id: 'lansia', number: 12, label: 'Lansia' },
] as const

// ==================== Import massal CKG & POSBINDU ====================
// Struktur import mencakup SEMUA seksi pada form pemeriksaan (1–12): identitas,
// pemeriksaan kesehatan, perkawinan, merokok, riwayat penyakit & PTM, aktivitas
// fisik, jalan kaki, olahraga, gigi, pola hidup, penglihatan/pendengaran/edukasi,
// serta pemeriksaan lansia.
// Spesifikasi kolom adalah SATU sumber (header, sheet Panduan, dan validasi
// parser memakai daftar yang sama) sehingga template tidak bisa menyimpang.

type PosyanduImportKind = 'date' | 'text' | 'enum' | 'number' | 'integer' | 'multi'

type PosyanduImportField = {
  header: string
  wajib: 'Wajib' | 'Opsional' | '-'
  cara: string
  kind: PosyanduImportKind
  options?: readonly string[]
  items?: readonly { code: string; label: string }[]
  min?: number
  max?: number
}

// Jenis olahraga pada form memuat opsi "Lainnya" (memicu kolom keterangan).
const POSYANDU_EXERCISE_ITEMS = [...POSYANDU_EXERCISE_TYPES, 'Lainnya'].map((t) => ({ code: t, label: t }))
const POSYANDU_PTM_HISTORY_ITEMS = POSYANDU_PTM_HISTORY_OPTIONS.map((t) => ({ code: t, label: t }))
const POSYANDU_YES_NO = ['Ya', 'Tidak'] as const
const POSYANDU_YES_NO_LAINNYA = ['Ya', 'Tidak', 'Lainnya'] as const

const POSYANDU_IMPORT_FIELDS: PosyanduImportField[] = [
  // ---------- 1. Data Identitas dan Lokasi ----------
  { header: 'Tanggal Pemeriksaan', wajib: 'Wajib', cara: 'Format YYYY-MM-DD, mis. 2026-12-23', kind: 'date' },
  { header: 'Sasaran Pasien', wajib: 'Opsional', cara: 'Baru / Lama', kind: 'enum', options: POSYANDU_PATIENT_TARGET_OPTIONS },
  { header: 'Kelurahan', wajib: 'Wajib', cara: 'Nama persis seperti menu Wilayah, mis. PADASUKA — harus termasuk wilayah posyandu (Padasuka/Setiamanah)', kind: 'text' },
  { header: 'RW', wajib: 'Opsional', cara: 'Nomor RW pada kelurahan tsb; kosongkan bila tidak diketahui. Format sel Teks (nol depan "01" tetap diterima)', kind: 'text' },
  { header: 'RT', wajib: 'Opsional', cara: 'Nomor RT pada RW tsb; kosongkan bila tidak diketahui', kind: 'text' },
  { header: 'Nama Posyandu', wajib: 'Wajib', cara: 'Harus ada di tab Master Posyandu dan sesuai wilayah kelurahan', kind: 'text' },
  { header: 'Nama Lengkap', wajib: 'Wajib', cara: 'Sesuai KTP', kind: 'text' },
  { header: 'No. KK', wajib: 'Opsional', cara: '16 digit angka (format sel Teks); kosongkan bila tidak diketahui. Tersimpan pada data peserta', kind: 'text' },
  { header: 'NIK', wajib: 'Opsional', cara: 'Opsional / disarankan: 16 digit angka (format sel Teks). Bila diisi, NIK baru membuat peserta baru; NIK lama memakai data peserta tersebut. Kosongkan bila tidak diketahui', kind: 'text' },
  { header: 'Tanggal Lahir', wajib: 'Opsional', cara: 'Format YYYY-MM-DD; tidak boleh melebihi tanggal pemeriksaan. Umur (Tahun/Bulan/Hari) dihitung & disimpan otomatis', kind: 'date' },
  { header: 'No. Telp', wajib: 'Opsional', cara: 'Format sel Teks agar nol depan tidak hilang, mis. 081234567890', kind: 'text' },
  { header: 'Alamat', wajib: 'Opsional', cara: 'Alamat rumah peserta', kind: 'text' },
  { header: 'Jenis Kelamin', wajib: 'Opsional', cara: 'Laki-Laki / Perempuan', kind: 'enum', options: POSYANDU_GENDER_OPTIONS },
  { header: 'Status Pendidikan', wajib: 'Opsional', cara: 'SD/Sederajat, SMP/Sederajat, SMA/SMK/Sederajat, D1, D3, D4, S1, S2, S3, > S3', kind: 'enum', options: POSYANDU_EDUCATION_OPTIONS },
  { header: 'Pekerjaan', wajib: 'Opsional', cara: 'Belum Bekerja, Buruh, Dokter/Bidan, Dosen/Guru, Ibu Rumah Tangga, Karyawan/Pegawai, Pedagang/Wiraswasta, Pelajar, Pengemudi, Pensiunan, PNS, TNI/POLRI, BUMN, Lainnya', kind: 'enum', options: POSYANDU_OCCUPATION_OPTIONS },
  { header: 'Golongan Darah', wajib: 'Opsional', cara: 'A / B / O / AB', kind: 'enum', options: POSYANDU_BLOOD_TYPE_OPTIONS },
  // ---------- 2. Pemeriksaan Kesehatan ----------
  { header: 'Berat Badan (kg)', wajib: 'Opsional', cara: 'Angka ≥ 0; desimal boleh koma (mis. 62,5)', kind: 'number', min: 0 },
  { header: 'Tinggi Badan (cm)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  { header: 'Lingkar Perut (cm)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  { header: 'LILA (cm)', wajib: 'Opsional', cara: 'Lingkar Lengan Atas; angka ≥ 0 (tidak boleh negatif)', kind: 'number', min: 0 },
  { header: 'Sistolik (mmHg)', wajib: 'Opsional', cara: 'Bilangan bulat', kind: 'integer', min: 0 },
  { header: 'Diastolik (mmHg)', wajib: 'Opsional', cara: 'Bilangan bulat', kind: 'integer', min: 0 },
  { header: 'Pemeriksaan Gula Darah', wajib: 'Opsional', cara: 'Sewaktu / Puasa / Lainnya', kind: 'enum', options: ['Sewaktu', 'Puasa', 'Lainnya'] },
  { header: 'Keterangan Gula Darah', wajib: 'Opsional', cara: 'Hanya dipakai bila Pemeriksaan Gula Darah = Lainnya; selain itu diabaikan', kind: 'text' },
  { header: 'Hasil Gula Darah (mg/dL)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  { header: 'Kolesterol (mg/dL)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  { header: 'Asam Urat (mg/dL)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  // ---------- 3. Status Perkawinan dan Kehamilan ----------
  { header: 'Status Perkawinan', wajib: 'Opsional', cara: 'Menikah / Belum Menikah / Cerai Mati / Cerai Hidup', kind: 'enum', options: ['Menikah', 'Belum Menikah', 'Cerai Mati', 'Cerai Hidup'] },
  { header: 'Sedang Hamil', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Ada Rencana Hamil', wajib: 'Opsional', cara: 'Ya / Tidak; hanya dipakai bila Sedang Hamil = Tidak', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Menggunakan KB', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya; hanya dipakai bila Sedang Hamil = Tidak', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Keterangan KB', wajib: 'Opsional', cara: 'Hanya dipakai bila Menggunakan KB = Lainnya', kind: 'text' },
  // ---------- 4. Riwayat Merokok ----------
  { header: 'Riwayat Merokok', wajib: 'Opsional', cara: 'Tidak Pernah Merokok / Pernah Merokok (15 Tahun Terakhir) / Merokok', kind: 'enum', options: ['Tidak Pernah Merokok', 'Pernah Merokok (15 Tahun Terakhir)', 'Merokok'] },
  { header: 'Batang per Hari', wajib: 'Opsional', cara: 'Bilangan bulat; hanya dipakai bila Riwayat Merokok = Merokok', kind: 'integer', min: 0 },
  { header: 'Jenis Rokok', wajib: 'Opsional', cara: 'Elektrik / Konvensional / Keduanya; hanya dipakai bila Merokok', kind: 'enum', options: ['Elektrik', 'Konvensional', 'Keduanya'] },
  { header: 'Di Rumah Ada yang Merokok', wajib: 'Opsional', cara: 'Ya / Tidak; hanya dipakai bila Riwayat Merokok = Merokok', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Lokasi Merokok', wajib: 'Opsional', cara: 'Di Dalam Rumah / Di Luar Rumah / Keduanya; hanya dipakai bila Di Rumah = Ya', kind: 'enum', options: ['Di Dalam Rumah', 'Di Luar Rumah', 'Keduanya'] },
  // ---------- 5. Riwayat Penyakit ----------
  { header: 'Riwayat Batuk', wajib: 'Opsional', cara: 'Tidak Pernah / Kurang dari 1 Minggu / Lebih dari 1 Minggu', kind: 'enum', options: ['Tidak Pernah', 'Kurang dari 1 Minggu', 'Lebih dari 1 Minggu'] },
  { header: 'Riwayat Kolesterol Tinggi', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Riwayat Kusta', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Keterangan Kusta', wajib: 'Opsional', cara: 'Hanya dipakai bila Riwayat Kusta = Lainnya', kind: 'text' },
  { header: 'Riwayat Penyakit Kulit', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Keterangan Penyakit Kulit', wajib: 'Opsional', cara: 'Hanya dipakai bila Riwayat Penyakit Kulit = Lainnya', kind: 'text' },
  { header: 'Riwayat TB Baru', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Keterangan TB Baru', wajib: 'Opsional', cara: 'Hanya dipakai bila Riwayat TB Baru = Lainnya', kind: 'text' },
  { header: 'Riwayat PTM Pada Keluarga', wajib: 'Opsional', cara: 'Boleh lebih dari satu, dipisah koma/titik koma: Benjolan Abnormal Pada Payudara; Kolesterol Tinggi; Hipertensi; Asma; Diabetes; Kanker; Jantung; Stroke. Kosongkan bila tidak ada', kind: 'multi', items: POSYANDU_PTM_HISTORY_ITEMS },
  { header: 'Riwayat PTM Diri Sendiri', wajib: 'Opsional', cara: 'Boleh lebih dari satu seperti Riwayat PTM Pada Keluarga', kind: 'multi', items: POSYANDU_PTM_HISTORY_ITEMS },
  // ---------- 6. Aktivitas Fisik Harian ----------
  { header: 'Aktivitas Fisik', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Jenis Aktivitas', wajib: 'Opsional', cara: 'Boleh lebih dari satu, dipisah koma/ titik koma: Memasak; Mencuci; Mengasuh Anak; Mengangkat Beban. Hanya dipakai bila Aktivitas Fisik = Ya', kind: 'multi', items: POSYANDU_ACTIVITY_ITEMS },
  { header: 'Hari Aktivitas per Minggu', wajib: 'Opsional', cara: 'Bilangan bulat 1–7; hanya dipakai bila Aktivitas Fisik = Ya', kind: 'integer', min: 1, max: 7 },
  { header: 'Keterangan Aktivitas Fisik', wajib: 'Opsional', cara: 'Hanya dipakai bila Aktivitas Fisik = Lainnya', kind: 'text' },
  // ---------- 7. Aktivitas Berjalan Kaki ----------
  { header: 'Berjalan Kaki', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Kali Berjalan per Minggu', wajib: 'Opsional', cara: 'Bilangan bulat; hanya dipakai bila Berjalan Kaki = Ya', kind: 'integer', min: 0 },
  { header: 'Keterangan Berjalan Kaki', wajib: 'Opsional', cara: 'Hanya dipakai bila Berjalan Kaki = Lainnya', kind: 'text' },
  // ---------- 8. Aktivitas Olahraga ----------
  { header: 'Olahraga', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Jenis Olahraga', wajib: 'Opsional', cara: 'Boleh lebih dari satu, dipisah koma/titik koma: Senam Aerobik; Sepak Bola; Bersepeda; Berenang; Lainnya. Hanya dipakai bila Olahraga = Ya', kind: 'multi', items: POSYANDU_EXERCISE_ITEMS },
  { header: 'Hari Olahraga per Minggu', wajib: 'Opsional', cara: 'Bilangan bulat; hanya dipakai bila Olahraga = Ya', kind: 'integer', min: 0 },
  { header: 'Keterangan Olahraga', wajib: 'Opsional', cara: 'Dipakai bila Olahraga = Lainnya atau Jenis Olahraga memuat Lainnya', kind: 'text' },
  // ---------- 9. Pemeriksaan Kesehatan Gigi ----------
  { header: 'Karies Gigi', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Jumlah Karies', wajib: 'Opsional', cara: 'Bilangan bulat; hanya dipakai bila Karies Gigi = Ya', kind: 'integer', min: 0 },
  { header: 'Keterangan Karies', wajib: 'Opsional', cara: 'Hanya dipakai bila Karies Gigi = Lainnya', kind: 'text' },
  { header: 'Gigi Hilang/Dicabut', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Jumlah Gigi Hilang', wajib: 'Opsional', cara: 'Bilangan bulat; hanya dipakai bila Gigi Hilang/Dicabut = Ya', kind: 'integer', min: 0 },
  { header: 'Keterangan Gigi Hilang', wajib: 'Opsional', cara: 'Hanya dipakai bila Gigi Hilang/Dicabut = Lainnya', kind: 'text' },
  { header: 'Gigi Goyang', wajib: 'Opsional', cara: 'Ya / Tidak / Lainnya', kind: 'enum', options: POSYANDU_YES_NO_LAINNYA },
  { header: 'Jumlah Gigi Goyang', wajib: 'Opsional', cara: 'Bilangan bulat; hanya dipakai bila Gigi Goyang = Ya', kind: 'integer', min: 0 },
  { header: 'Keterangan Gigi Goyang', wajib: 'Opsional', cara: 'Hanya dipakai bila Gigi Goyang = Lainnya', kind: 'text' },
  // ---------- 10. Pola Hidup dan Faktor Risiko ----------
  { header: 'Gula Berlebih', wajib: 'Opsional', cara: 'Ya / Tidak (kosong = belum diisi, bukan Tidak)', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Garam Berlebih', wajib: 'Opsional', cara: 'Ya / Tidak (kosong = belum diisi, bukan Tidak)', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Lemak Berlebih', wajib: 'Opsional', cara: 'Ya / Tidak (kosong = belum diisi, bukan Tidak)', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Kurang Makan Buah dan Sayur', wajib: 'Opsional', cara: 'Ya / Tidak (kosong = belum diisi, bukan Tidak)', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Konsumsi Alkohol', wajib: 'Opsional', cara: 'Ya / Tidak (kosong = belum diisi, bukan Tidak)', kind: 'enum', options: POSYANDU_YES_NO },
  // ---------- 11. Penglihatan, Pendengaran dan Edukasi ----------
  { header: 'Menggunakan Kacamata', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Jenis Kacamata', wajib: 'Opsional', cara: 'Plus / Minus / Silindris / Progresif / Minus + Silindris; hanya dipakai bila Menggunakan Kacamata = Ya', kind: 'enum', options: POSYANDU_GLASSES_TYPE_OPTIONS },
  { header: 'Ukuran Kacamata', wajib: 'Opsional', cara: 'Angka desimal (boleh negatif untuk lensa minus, mis. -2,50); hanya dipakai bila Menggunakan Kacamata = Ya', kind: 'number' },
  { header: 'Gangguan Pendengaran Telinga Kiri', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Gangguan Pendengaran Telinga Kanan', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: POSYANDU_YES_NO },
  { header: 'Edukasi', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: POSYANDU_YES_NO },
  // ---------- 12. Pemeriksaan Lansia ----------
  { header: 'Tingkat Kemandirian', wajib: 'Opsional', cara: 'A Mandiri / B Ketergantungan / C Ketergantungan Total / D Bukan Lansia. Usia < 60 tahun otomatis D; usia ≥ 60 tahun hanya A/B/C', kind: 'enum', options: ['A', 'B', 'C', 'D'] },
  { header: 'Hasil Skrining Sekilas', wajib: 'Opsional', cara: 'DBN / Rujuk / Tidak Dilakukan Pemeriksaan; hanya untuk usia ≥ 60 tahun (selain itu diabaikan)', kind: 'enum', options: POSYANDU_ELDERLY_SCREENING_OPTIONS },
]

const POSYANDU_IMPORT_HEADERS = POSYANDU_IMPORT_FIELDS.map((f) => f.header)
// Hanya kolom bertanda "Wajib" yang harus ada di file import; kolom opsional
// boleh dihapus / tidak disertakan dan nilainya dianggap kosong.
const POSYANDU_REQUIRED_IMPORT_HEADERS = POSYANDU_IMPORT_FIELDS
  .filter((f) => f.wajib === 'Wajib')
  .map((f) => f.header)
const POSYANDU_IMPORT_FIELD_BY_HEADER = new Map<string, PosyanduImportField>(
  POSYANDU_IMPORT_FIELDS.map((f) => [f.header, f] as const),
)

type PosyanduImportRow = {
  rowNum: number
  nik: string
  fullName: string
  form: PosyanduForm
}

function downloadPosyanduImportTemplate() {
  const header = [...POSYANDU_IMPORT_HEADERS]
  // Contoh baris dibuat dari daftar header agar urutannya tidak mungkin salah.
  const exampleFrom = (values: Record<string, string | number>): (string | number)[] =>
    header.map((h) => (values[h] ?? ''))
  const exampleA = exampleFrom({
    'Tanggal Pemeriksaan': '2026-12-23', 'Sasaran Pasien': 'Baru', 'Kelurahan': 'PADASUKA', 'RW': '21', 'RT': '5',
    'Nama Posyandu': 'Melati 21B', 'Nama Lengkap': 'Contoh Peserta Satu', 'No. KK': '3273010101010003', 'NIK': '3273010101010001',
    'Tanggal Lahir': '1980-05-12', 'No. Telp': '081234567890', 'Alamat': 'Jl. Contoh No. 1',
    'Jenis Kelamin': 'Laki-Laki', 'Status Pendidikan': 'SMA/SMK/Sederajat', 'Pekerjaan': 'Pedagang/Wiraswasta', 'Golongan Darah': 'O',
    'Berat Badan (kg)': 62.5, 'Tinggi Badan (cm)': 168, 'Lingkar Perut (cm)': 84, 'LILA (cm)': 26,
    'Sistolik (mmHg)': 120, 'Diastolik (mmHg)': 80, 'Pemeriksaan Gula Darah': 'Sewaktu',
    'Hasil Gula Darah (mg/dL)': 100, 'Kolesterol (mg/dL)': 180, 'Asam Urat (mg/dL)': 4.5,
    'Status Perkawinan': 'Menikah', 'Sedang Hamil': 'Tidak', 'Menggunakan KB': 'Ya',
    'Riwayat Merokok': 'Tidak Pernah Merokok', 'Riwayat Batuk': 'Tidak Pernah',
    'Riwayat PTM Diri Sendiri': 'Kolesterol Tinggi; Hipertensi',
    'Aktivitas Fisik': 'Ya', 'Jenis Aktivitas': 'Memasak; Mencuci', 'Hari Aktivitas per Minggu': 5,
    'Berjalan Kaki': 'Ya', 'Kali Berjalan per Minggu': 3,
    'Olahraga': 'Ya', 'Jenis Olahraga': 'Bersepeda', 'Hari Olahraga per Minggu': 2,
    'Karies Gigi': 'Tidak', 'Gigi Hilang/Dicabut': 'Tidak', 'Gigi Goyang': 'Tidak',
    'Gula Berlebih': 'Tidak', 'Garam Berlebih': 'Ya', 'Lemak Berlebih': 'Tidak',
    'Kurang Makan Buah dan Sayur': 'Ya', 'Konsumsi Alkohol': 'Tidak',
    'Menggunakan Kacamata': 'Tidak', 'Gangguan Pendengaran Telinga Kiri': 'Tidak',
    'Gangguan Pendengaran Telinga Kanan': 'Tidak', 'Edukasi': 'Ya',
    'Tingkat Kemandirian': 'D',
  })
  const exampleB = exampleFrom({
    'Tanggal Pemeriksaan': '2026-12-23', 'Sasaran Pasien': 'Lama', 'Kelurahan': 'SETIAMANAH',
    'Nama Posyandu': '(2) Sedap Malam', 'Nama Lengkap': 'Contoh Peserta Dua', 'No. KK': '3273010101020004', 'NIK': '3273010101020002',
    'Tanggal Lahir': '1958-03-05', 'Alamat': 'Jl. Contoh No. 2',
    'Jenis Kelamin': 'Perempuan', 'Status Pendidikan': 'D3', 'Pekerjaan': 'Karyawan/Pegawai', 'Golongan Darah': 'A',
    'Berat Badan (kg)': 55.5, 'Tinggi Badan (cm)': 152, 'LILA (cm)': 23,
    'Sistolik (mmHg)': 110, 'Diastolik (mmHg)': 70,
    'Status Perkawinan': 'Menikah', 'Sedang Hamil': 'Tidak',
    'Riwayat PTM Pada Keluarga': 'Diabetes; Hipertensi', 'Riwayat PTM Diri Sendiri': 'Jantung',
    'Menggunakan Kacamata': 'Ya', 'Jenis Kacamata': 'Minus', 'Ukuran Kacamata': -1.5,
    'Edukasi': 'Ya', 'Tingkat Kemandirian': 'A', 'Hasil Skrining Sekilas': 'DBN',
  })
  const dataWs = XLSX.utils.aoa_to_sheet([header])
  dataWs['!cols'] = header.map(() => ({ wch: 22 }))
  const exampleWs = XLSX.utils.aoa_to_sheet([header, exampleA, exampleB])
  exampleWs['!cols'] = dataWs['!cols']
  const panduanHeader = ['Kolom', 'Wajib?', 'Cara Isi']
  const panduanRows: string[][] = POSYANDU_IMPORT_FIELDS.map((f) => [f.header, f.wajib, f.cara])
  panduanRows.push(['Umur', '-', 'Tidak ada kolomnya: dihitung otomatis dari Tanggal Lahir s.d. Tanggal Pemeriksaan (Tahun/Bulan/Hari).'])
  panduanRows.push(['Kosong = belum diisi', '-', 'Kolom opsional yang dikosongkan TIDAK dianggap "Tidak" — hanya pilihan Ya/Tidak yang diketik yang tersimpan.'])
  panduanRows.push(['Kolom opsional', '-', 'Header bertanda "Opsional" boleh dihapus / tidak disertakan — nilainya dianggap kosong. Hanya header bertanda "Wajib" yang harus ada di file.'])
  panduanRows.push(['NIK kosong', '-', 'NIK bersifat opsional / disarankan. Baris tanpa NIK tetap bisa diimpor; peserta baru tetap dibuat berdasarkan nama, tanggal lahir, dan posyandu. NIK yang diisi harus 16 digit angka.'])
  const panduanWs = XLSX.utils.aoa_to_sheet([panduanHeader, ...panduanRows])
  panduanWs['!cols'] = [{ wch: 34 }, { wch: 12 }, { wch: 100 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, dataWs, 'Data')
  XLSX.utils.book_append_sheet(wb, exampleWs, 'Contoh')
  XLSX.utils.book_append_sheet(wb, panduanWs, 'Panduan')
  XLSX.writeFile(wb, 'template_import_ckg_posbindu.xlsx')
}

/**
 * Combobox pencarian untuk pilih satu dari daftar — ketik untuk mencari,
 * lalu pilih dari saran yang muncul (pola sama seperti pencarian Lokasi).
 * `kaders` berupa baris profil (id, full_name, username).
 */
function KaderSelect({ kaders, value, onChange, inputId }: {
  kaders: Record<string, any>[]
  value: string
  onChange: (id: string) => void
  inputId: string
}) {
  const labelFor = (k: Record<string, any>) => {
    const name = String(k.full_name ?? k.username ?? '').trim()
    const username = String(k.username ?? '').trim()
    return username && name && username.toLowerCase() !== name.toLowerCase() ? `${name} (${username})` : (name || username)
  }
  const selected = kaders.find((k) => k.id === value)
  const [query, setQuery] = useState(selected ? labelFor(selected) : '')
  // Sinkronkan teks input hanya saat nilai berubah DARI LUAR (edit/simpan).
  const lastValue = useRef(value)
  useEffect(() => {
    if (lastValue.current === value) return
    lastValue.current = value
    const sel = kaders.find((k) => k.id === value)
    setQuery(sel ? labelFor(sel) : '')
  }, [value, kaders])
  return (
    <>
      <input
        autoComplete="off"
        list={inputId}
        type="text"
        value={query}
        placeholder="Ketik nama atau username kader…"
        onChange={(e) => {
          const text = e.target.value
          setQuery(text)
          const norm = text.trim().toLowerCase()
          // Cocokkan label lengkap, nama, atau username → pilih id; selain itu kosongkan.
          const match = kaders.find((k) =>
            norm === labelFor(k).toLowerCase()
            || norm === String(k.full_name ?? '').trim().toLowerCase()
            || norm === String(k.username ?? '').trim().toLowerCase()
          )
          const nextId = match ? match.id : ''
          lastValue.current = nextId
          if (nextId !== value) onChange(nextId)
        }}
      />
      <datalist id={inputId}>
        {kaders.map((k) => <option key={k.id} value={labelFor(k)} />)}
      </datalist>
    </>
  )
}

/**
 * Urutkan nama posyandu secara alami (natural sort), bukan abjad biasa:
 * "Melati 1, Melati 2, Melati 2A, …, Melati 10, Melati 10A" — bukan
 * "Melati 1, Melati 10, Melati 11, Melati 2".
 */
function sortPosyanduNatural(rows: Record<string, any>[]): Record<string, any>[] {
  return [...rows].sort((a, b) =>
    String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'id-ID', {
      numeric: true,
      sensitivity: 'base',
    }))
}

type PosyanduForm = Record<string, any>

function emptyPosyanduForm(): PosyanduForm {
  const form: PosyanduForm = {}
  for (const column of POSYANDU_EXAM_COLUMNS) form[column] = ''
  form.exam_date = defaultFilterEnd()
  // Aktivitas fisik harian: boleh lebih dari satu aktivitas dipilih.
  form.physical_activity_codes = []
  form.physical_activity_status = ''
  form.physical_activity_days = ''
  form.physical_activity_note = ''
  form.exercise_types = []
  // Riwayat PTM keluarga & diri sendiri: multi pilihan (JSONB array).
  form.ptm_family_history = []
  form.ptm_self_history = []
  form.nik = ''
  form.full_name = ''
  form.kk_number = ''
  form.birth_date = ''
  form.phone = ''
  form.gender = ''
  form.education_level = ''
  form.occupation = ''
  form.blood_type = ''
  form.participant_id = ''
  return form
}

// Aktivitas fisik harian boleh lebih dari satu pilihan. Data lama hanya
// menyimpan satu `code`, jadi tetap dibaca lewat helper ini.
function posyanduActivityCodes(saved: Record<string, any> | null | undefined): string[] {
  if (!saved) return []
  if (Array.isArray(saved.codes)) return saved.codes.filter((code: unknown) => typeof code === 'string' && code)
  return typeof saved.code === 'string' && saved.code ? [saved.code] : []
}

// Riwayat PTM bisa banyak pilihan (JSONB array di database). Data lama yang
// masih berupa teks satu nilai (sebelum migrasi) tetap dibaca sebagai array.
function posyanduTextList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string' && v !== '')
  if (typeof value === 'string' && value.trim() !== '') return [value.trim()]
  return []
}

function posyanduListText(value: unknown): string {
  return posyanduTextList(value).join(', ')
}

function posyanduNumber(value: unknown): number | null {
  const raw = String(value ?? '').trim().replace(/\s/g, '').replace(',', '.')
  if (raw === '') return null
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : null
}

// Umur kalender akurat (tahun/bulan/hari) dari tanggal lahir ke tanggal acuan.
// Mengembalikan null bila tanggal tidak valid atau lahir setelah acuan.
function posyanduAgeParts(birthDate: string, refDate: string): { years: number; months: number; days: number } | null {
  const birthMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthDate ?? '').trim())
  const refMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(refDate ?? '').trim())
  if (!birthMatch || !refMatch) return null
  let years = Number(refMatch[1]) - Number(birthMatch[1])
  let months = Number(refMatch[2]) - Number(birthMatch[2])
  let days = Number(refMatch[3]) - Number(birthMatch[3])
  if (days < 0) {
    months -= 1
    const prevMonth = Number(refMatch[2]) === 1 ? 12 : Number(refMatch[2]) - 1
    const prevYear = Number(refMatch[2]) === 1 ? Number(refMatch[1]) - 1 : Number(refMatch[1])
    days += new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate()
  }
  if (months < 0) { years -= 1; months += 12 }
  if (years < 0) return null
  return { years, months, days }
}

function posyanduAgeText(parts: { years: number; months: number; days: number } | null): string {
  if (!parts) return ''
  return `${parts.years} Tahun ${parts.months} Bulan ${parts.days} Hari`
}

// Kolom bertipe tanggal: kosong harus null (string kosong ditolak database).
const POSYANDU_DATE_COLUMNS = ['birth_date'] as const

// Kolom bertipe enum (punya CHECK di database): nilai kosong harus dikirim
// sebagai null — string kosong akan ditolak oleh constraint-nya.
const POSYANDU_ENUM_COLUMNS = [
  'blood_sugar_type', 'marital_status', 'is_pregnant', 'pregnancy_plan', 'kb_usage',
  'smoking_status', 'cigarette_type', 'household_smoker', 'smoking_location',
  'cough_history', 'high_cholesterol', 'leprosy', 'skin_disease', 'new_tb',
  'walking', 'exercise', 'dental_caries', 'missing_teeth', 'loose_teeth',
  'gender', 'education_level', 'occupation', 'blood_type',
  'patient_target',
  'excess_sugar', 'excess_salt', 'excess_fat', 'low_fruit_veg', 'alcohol_consumption',
  'uses_glasses', 'glasses_type', 'hearing_left', 'hearing_right', 'education_given',
  'independence_level', 'elderly_screening_result',
] as const

// Kolom UUID menolak string kosong — pilihan yang dikosongkan harus null.
const POSYANDU_UUID_COLUMNS = ['participant_id', 'posyandu_id', 'kelurahan_id', 'rw_id', 'rt_id'] as const

function pickPosyanduFields(source: PosyanduForm, keys: readonly string[]): PosyanduForm {
  const payload: PosyanduForm = {}
  for (const key of keys) payload[key] = source[key] ?? ''
  for (const key of POSYANDU_NUMERIC_COLUMNS) {
    if (key in payload) payload[key] = posyanduNumber(payload[key])
  }
  for (const key of POSYANDU_DATE_COLUMNS) {
    if (key in payload && !payload[key]) payload[key] = null
  }
  for (const key of POSYANDU_ENUM_COLUMNS) {
    if (key in payload && (payload[key] === '' || payload[key] === undefined)) payload[key] = null
  }
  for (const key of POSYANDU_UUID_COLUMNS) {
    if (key in payload && (payload[key] === '' || payload[key] === undefined)) payload[key] = null
  }
  // JSONB hanya dikirim bila memang termasuk kolom yang diminta (bukan untuk
  // master peserta yang tidak punya kolom tersebut).
  if ('physical_activities' in payload) {
    payload.physical_activities = Array.isArray(source.physical_activities) ? source.physical_activities : []
  }
  if ('exercise_types' in payload) {
    payload.exercise_types = Array.isArray(source.exercise_types) ? source.exercise_types : []
  }
  if ('ptm_family_history' in payload) {
    payload.ptm_family_history = posyanduTextList(source.ptm_family_history)
  }
  if ('ptm_self_history' in payload) {
    payload.ptm_self_history = posyanduTextList(source.ptm_self_history)
  }
  return payload
}

// ==================== Navigasi form dengan tombol panah ====================
// Pindah antar field / tombol memakai panah keyboard (Tab tetap berfungsi):
//   • Select     : ← / → pindah field; ↑ / ↓ tetap memilih opsi.
//   • Input teks : panah memindahkan fokus hanya saat kursor sudah di ujung
//                  teks, sehingga koreksi ejaan tetap nyaman.
//   • Lainnya     : ← / ↑ ke sebelumnya, → / ↓ ke berikutnya (dibungkus).
type ArrowNavEvent = { key: string; target: EventTarget | null; preventDefault: () => void }

function moveFocusWithArrows(event: ArrowNavEvent, container: HTMLElement | null) {
  const key = event.key
  let direction = 0
  if (key === 'ArrowRight' || key === 'ArrowDown') direction = 1
  else if (key === 'ArrowLeft' || key === 'ArrowUp') direction = -1
  else return
  const target = event.target as HTMLElement | null
  if (!container || !target || !container.contains(target)) return

  const tag = target.tagName
  if (tag === 'SELECT') {
    // ↑ / ↓ dipakai browser untuk memilih opsi — jangan disentuh.
    if (key === 'ArrowUp' || key === 'ArrowDown') return
  } else if (tag === 'INPUT' || tag === 'TEXTAREA') {
    const el = target as HTMLInputElement
    const type = (el.type || 'text').toLowerCase()
    // Input tanggal/jam punya gerak panah bawaan (pindah segmen / ubah nilai)
    // — jangan disentuh agar pengisian tetap nyaman.
    if (['date', 'datetime-local', 'month', 'week', 'time'].includes(type)) return
    const textLike = tag === 'TEXTAREA' || ['text', 'search', 'email', 'url', 'tel', 'password'].includes(type)
    if (textLike && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
      const atStart = el.selectionStart === 0 && el.selectionEnd === 0
      const atEnd = el.selectionStart === el.value.length && el.selectionEnd === el.value.length
      // Gerakkan kursor dulu; pindah field hanya saat sudah mencapai ujung.
      if (direction < 0 ? !atStart : !atEnd) return
    }
  }

  const selector = 'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'
  const focusables = Array.from(container.querySelectorAll<HTMLElement>(selector))
    .filter((el) => el.offsetWidth > 0 || el.offsetHeight > 0)
  const index = focusables.indexOf(target)
  if (index < 0 || focusables.length === 0) return
  const next = focusables[(index + direction + focusables.length) % focusables.length]
  if (!next) return
  event.preventDefault()
  next.focus()
  if (next instanceof HTMLInputElement || next instanceof HTMLTextAreaElement) {
    const pos = direction > 0 ? 0 : next.value.length
    try { next.setSelectionRange(pos, pos) } catch { /* tipe input tanpa selection (mis. date) */ }
  }
}

function PosyanduPage({ profile, kelurahan, rw, rt }: { profile: UserProfile | null; kelurahan: Region[]; rw: Region[]; rt: Region[] }) {
  const [tab, setTab] = useState<'dashboard' | 'daftar' | 'master'>('dashboard')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<{ id: string; participantId: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [posyanduList, setPosyanduList] = useState<Record<string, any>[]>([])
  const [exams, setExams] = useState<Record<string, any>[]>([])
  const [participants, setParticipants] = useState<Record<string, any>[]>([])

  const [formData, setFormData] = useState<PosyanduForm>(() => emptyPosyanduForm())
  const [activeFormSection, setActiveFormSection] = useState<string>(POSYANDU_FORM_SECTIONS[0].id)
  const [nikInfo, setNikInfo] = useState('')
  const [participantQuery, setParticipantQuery] = useState('')
  const [participantResults, setParticipantResults] = useState<Record<string, any>[]>([])

  const [filterWilayah, setFilterWilayah] = useState('')
  const [filterPosyandu, setFilterPosyandu] = useState('')
  const [filterKelurahanId, setFilterKelurahanId] = useState('')
  const [filterRwId, setFilterRwId] = useState('')
  const [filterRtId, setFilterRtId] = useState('')
  const [filterStart, setFilterStart] = useState(defaultFilterStart())
  const [filterEnd, setFilterEnd] = useState(defaultFilterEnd())
  const [searchQuery, setSearchQuery] = useState('')
  // Filter dashboard (periode/kelurahan/RW/RT/posyandu/kader) — pola sama seperti modul CKG & POSYANDU anak.
  const [dashStart, setDashStart] = useState(defaultFilterStart())
  const [dashEnd, setDashEnd] = useState(defaultFilterEnd())
  const [dashKelurahanId, setDashKelurahanId] = useState('')
  const [dashRwId, setDashRwId] = useState('')
  const [dashRtId, setDashRtId] = useState('')
  const [dashPosyanduId, setDashPosyanduId] = useState('')
  const [dashKaderId, setDashKaderId] = useState('')
  // Daftar mengikuti pola Entry Data: pagination + multi-select + detail baris.
  const [tablePage, setTablePage] = useState(1)
  const [selectedExamIds, setSelectedExamIds] = useState<string[]>([])
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const [bulkConfirmText, setBulkConfirmText] = useState('')
  const [notice, setNotice] = useState<{ kind: 'info' | 'warn'; text: string } | null>(null)
  const [viewExam, setViewExam] = useState<Record<string, any> | null>(null)
  const [duplicateSourceLabel, setDuplicateSourceLabel] = useState('')
  const [focusExamDate, setFocusExamDate] = useState(false)
  const examDateRef = useRef<HTMLInputElement>(null)

  // Master posyandu
  const [masterFormOpen, setMasterFormOpen] = useState(false)
  const [masterEditing, setMasterEditing] = useState<Record<string, any> | null>(null)
  const [masterName, setMasterName] = useState('')
  const [masterWilayah, setMasterWilayah] = useState('')
  const [masterKaderId, setMasterKaderId] = useState('')
  const [kaderList, setKaderList] = useState<Record<string, any>[]>([])
  const [masterSearch, setMasterSearch] = useState('')
  const [masterWilayahFilter, setMasterWilayahFilter] = useState('')
  // Ref form master: dipakai untuk langsung melompat ke form saat Edit/Tambah diklik
  // (form berada di atas halaman, sedangkan user biasanya sedang di posisi tabel).
  const masterFormRef = useRef<HTMLFormElement>(null)

  // Import massal CKG & POSBINDU (template Excel).
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [importWarnings, setImportWarnings] = useState<string[]>([])
  const [pendingImport, setPendingImport] = useState<PosyanduImportRow[] | null>(null)
  const [importing, setImporting] = useState(false)
  const [importProgress, setImportProgress] = useState('')
  const posyanduImportRef = useRef<HTMLInputElement>(null)

  // Master Posyandu punya akses TERPISAH dari modul CKG & POSBINDU:
  // admin perlu dicentang "Master Posyandu" di modul Pengguna, selain modul
  // CKG & POSBINDU itu sendiri. Kader tidak pernah mendapat akses ini.
  const canManageMaster = canAccessModule(profile, 'posyandu') && canAccessModule(profile, 'posyandu_master')
  const showMasterTab = canManageMaster
  const isKader = profile?.role === 'kader'
  // Skema kader mengikuti Entry Data: terkunci pada wilayah posyandu sendiri
  // (1 kelurahan & 1 RW, boleh >1 RT) dan hanya melihat data milik sendiri.
  const kaderKelurahan = isKader && profile?.kelurahanId ? kelurahan.filter((k) => k.id === profile.kelurahanId) : kelurahan
  const kaderRw = !isKader
    ? rw
    : profile?.rwId
      ? rw.filter((r) => r.id === profile.rwId)
      : profile?.kelurahanId
        ? rw.filter((r) => r.kelurahanId === profile.kelurahanId)
        : rw
  const kaderRtIdSet = isKader ? new Set<string>(profile?.rtIds?.length ? profile.rtIds : profile?.rtId ? [profile.rtId] : []) : null
  const kaderRt = !isKader
    ? rt
    : kaderRtIdSet && kaderRtIdSet.size > 0
      ? rt.filter((r) => kaderRtIdSet.has(r.id))
      : profile?.rwId
        ? rt.filter((r) => r.rwId === profile.rwId)
        : rt
  const kaderDefaultRtId = profile?.rtIds?.[0] || profile?.rtId || ''
  const participantsById = useMemo(() => {
    const map = new Map<string, Record<string, any>>()
    for (const item of participants) map.set(item.id, item)
    return map
  }, [participants])

  const set = (key: string, value: unknown) => setFormData((prev) => ({ ...prev, [key]: value }))

  function scrollToFormSection(sectionId: string) {
    const target = document.getElementById(`posyandu-form-${sectionId}`)
    if (!target) return
    setActiveFormSection(sectionId)
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.setTimeout(() => {
      target.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    }, 450)
  }

  // Petakan pesan validasi ke seksi terkait agar pengguna langsung diarahkan
  // ke bagian yang harus diperbaiki.
  const formSectionForError = (message: string): string => {
    const text = message.toLowerCase()
    if (/kacamata|penglihatan|pendengaran|telinga/.test(text)) return 'penglihatan'
    if (/kemandirian|skrining|lansia/.test(text)) return 'lansia'
    if (/gula berlebih|garam berlebih|lemak berlebih|buah dan sayur|alkohol/.test(text)) return 'pola-hidup'
    if (/umur|tanggal lahir/.test(text)) return 'identitas'
    if (/karies|gigi/.test(text)) return 'gigi'
    if (/olahraga/.test(text)) return 'olahraga'
    if (/berjalan kaki/.test(text)) return 'jalan-kaki'
    if (/aktivitas/.test(text)) return 'aktivitas'
    if (/batuk|kusta|penyakit kulit|tb baru|kolesterol tinggi/.test(text)) return 'penyakit'
    if (/rokok|merokok/.test(text)) return 'merokok'
    if (/hamil|kb\b|perkawinan/.test(text)) return 'perkawinan'
    if (/gula darah|kolesterol|asam urat|berat badan|tinggi badan|lingkar perut|tekanan darah/.test(text)) return 'pemeriksaan'
    return 'identitas'
  }

  // Kader: master posyandu yang kompatibel dengan mapping Pengguna.
  // Posyandu yang sudah dipetakan ke kader lain disembunyikan dari kader ini;
  // master yang belum dipetakan (kader_id kosong) tetap ditampilkan.
  const kaderPosyanduVisible = (item: Record<string, any>) => {
    if (!isKader) return true
    return !item.kader_id || item.kader_id === profile?.id
  }
  const posyanduOptions = posyanduList.filter((item) => (!formData.wilayah || item.wilayah === formData.wilayah) && kaderPosyanduVisible(item))
  const posyanduName = (id: string) => posyanduList.find((item) => item.id === id)?.name || '-'
  const kelName = (id: string) => kelurahan.find((item) => item.id === id)?.name || '-'
  // Kelurahan di master wilayah = wilayah posyandu (Padasuka / Setiamanah).
  const wilayahFromKelurahan = (kelId: string): string => {
    const name = kelurahan.find((item) => item.id === kelId)?.name ?? ''
    return POSYANDU_WILAYAH.find((w) => w.toLowerCase() === name.toLowerCase()) ?? ''
  }

  async function loadAll() {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    try {
      const kaderScope = profile?.role === 'kader'
      const [posyanduRows, examRows, participantRows, kaderRows] = await Promise.all([
        fetchAllRows<Record<string, any>>('posyandu', '*', undefined, { column: 'name', ascending: true }),
        // Kader tidak difilter di sisi klien: RLS sudah menampilkan data miliknya
        // sendiri DAN data pada posyandu yang dipetakan ke dirinya lewat Master
        // Posyandu (termasuk data yang diinput super_admin/admin untuk kader tsb).
        fetchAllRows<Record<string, any>>('posyandu_examinations', '*', undefined, { column: 'exam_date', ascending: false }),
        fetchAllRows<Record<string, any>>('posyandu_participants', '*', undefined, { column: 'full_name', ascending: true }),
        fetchAllRows<Record<string, any>>('profiles', 'id, full_name, username, role', (q) => q.eq('role', 'kader'), { column: 'full_name', ascending: true })
          .catch(() => [] as Record<string, any>[]),
      ])
      setPosyanduList(sortPosyanduNatural(posyanduRows))
      setExams(examRows)
      setParticipants(participantRows)
      // Kader hanya boleh membaca profilnya sendiri (RLS) — pastikan diri sendiri
      // selalu ada di daftar untuk tampilan nama kader.
      const kaderRowsWithSelf = kaderScope && profile && !kaderRows.some((k) => k.id === profile.id)
        ? [{ id: profile.id, full_name: profile.fullName, username: profile.username, role: 'kader' }, ...kaderRows]
        : kaderRows
      setKaderList(kaderRowsWithSelf)
    } catch (err) {
      console.error('Gagal memuat data posyandu:', err)
      setError(`Gagal memuat data: ${err instanceof Error ? err.message : 'koneksi bermasalah'}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadAll() }, [])

  // Kader: kunci filter & form ke wilayah posyandu sendiri (mengikuti skema Entry Data).
  useEffect(() => {
    if (!isKader) return
    if (profile?.kelurahanId) {
      setFilterKelurahanId((prev) => prev || profile.kelurahanId || '')
      setDashKelurahanId((prev) => prev || profile.kelurahanId || '')
      setFormData((prev) => prev.kelurahan_id ? prev : {
        ...prev,
        kelurahan_id: profile.kelurahanId || '',
        wilayah: wilayahFromKelurahan(profile.kelurahanId || '') || prev.wilayah,
        rw_id: prev.rw_id || profile.rwId || '',
        rt_id: prev.rt_id || kaderDefaultRtId,
      })
    }
    if (profile?.rwId) {
      setFilterRwId((prev) => prev || profile.rwId || '')
      setDashRwId((prev) => prev || profile.rwId || '')
    }
  }, [isKader, profile?.kelurahanId, profile?.rwId, kaderDefaultRtId])

  // Filter berubah → kembali ke halaman pertama dan bersihkan pilihan (pola Entry Data).
  useEffect(() => {
    setTablePage(1)
    setSelectedExamIds([])
    setBulkConfirmOpen(false)
    setBulkConfirmText('')
    setNotice(null)
    setViewExam(null)
  }, [searchQuery, filterStart, filterEnd, filterWilayah, filterPosyandu, filterKelurahanId, filterRwId, filterRtId])

  // Mode Duplicate: fokuskan Tanggal Pemeriksaan setelah form terbuka.
  useEffect(() => {
    if (!formOpen || !focusExamDate) return
    const timer = window.setTimeout(() => {
      examDateRef.current?.focus()
      examDateRef.current?.scrollIntoView({ block: 'center' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [formOpen, focusExamDate])

  // Bersihkan penanda Duplicate saat form ditutup/dibuka normal.
  useEffect(() => {
    if (formOpen) return
    setFocusExamDate(false)
    setDuplicateSourceLabel('')
  }, [formOpen])

  // Sorot tombol navigasi sesuai seksi yang sedang terlihat di layar.
  useEffect(() => {
    if (!formOpen || typeof IntersectionObserver === 'undefined') return
    const sections = POSYANDU_FORM_SECTIONS
      .map((item) => document.getElementById(`posyandu-form-${item.id}`))
      .filter(Boolean) as HTMLElement[]
    if (sections.length === 0) return
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) setActiveFormSection(entry.target.id.replace('posyandu-form-', ''))
      }
    }, { root: null, rootMargin: '-18% 0px -68% 0px', threshold: 0 })
    sections.forEach((section) => observer.observe(section))
    return () => observer.disconnect()
  }, [formOpen])

  // Geser tombol aktif ke tengah bilah navigasi (tanpa menggeser halaman).
  useEffect(() => {
    if (!formOpen) return
    const button = document.querySelector<HTMLButtonElement>(`[data-posyandu-nav="${activeFormSection}"]`)
    if (!button) return
    const rail = button.closest<HTMLElement>('.posyandu-form-nav-links')
    if (!rail) return
    const left = button.offsetLeft - (rail.clientWidth - button.clientWidth) / 2
    rail.scrollTo({ left: Math.max(0, left), behavior: 'smooth' })
  }, [activeFormSection, formOpen])

  // ---------- Pencarian peserta terdaftar (dipakai ulang untuk pemeriksaan) ----------
  useEffect(() => {
    const keyword = participantQuery.trim()
    if (keyword.length < 2) { setParticipantResults([]); return }
    let cancelled = false
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!supabase) return
        try {
          let query = supabase
            .from('posyandu_participants')
            .select('*')
            .or(`nik.eq.${keyword},full_name.ilike.%${keyword}%,kk_number.ilike.%${keyword}%`)
            .order('full_name')
            .limit(8)
          if (isKader && profile?.kelurahanId) query = query.eq('kelurahan_id', profile.kelurahanId)
          if (isKader && profile?.rwId) query = query.eq('rw_id', profile.rwId)
          if (isKader && kaderRtIdSet && kaderRtIdSet.size > 0) query = query.in('rt_id', [...kaderRtIdSet])
          const { data, error: searchError } = await query
          if (searchError) throw searchError
          if (!cancelled) setParticipantResults((data as Record<string, any>[]) ?? [])
        } catch (err) {
          console.error('Pencarian peserta gagal:', err)
          if (!cancelled) setParticipantResults([])
        }
      })()
    }, 400)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [participantQuery])

  function useParticipant(item: Record<string, any>) {
    setFormData((prev) => ({
      ...prev,
      participant_id: item.id,
      nik: item.nik ?? '',
      full_name: item.full_name ?? '',
      kk_number: item.kk_number ?? '',
      birth_date: item.birth_date ?? '',
      phone: item.phone ?? '',
      gender: item.gender ?? '',
      education_level: item.education_level ?? '',
      occupation: item.occupation ?? '',
      blood_type: item.blood_type ?? '',
      address: item.address ?? '',
      kelurahan_id: isKader && profile?.kelurahanId ? profile.kelurahanId : (item.kelurahan_id ?? ''),
      rw_id: isKader && profile?.rwId ? profile.rwId : (item.rw_id ?? ''),
      rt_id: isKader ? (kaderRtIdSet?.has(item.rt_id ?? '') ? item.rt_id : kaderDefaultRtId) : (item.rt_id ?? ''),
      posyandu_id: item.posyandu_id ?? prev.posyandu_id,
      wilayah: posyanduList.find((p) => p.id === (item.posyandu_id ?? ''))?.wilayah
        || wilayahFromKelurahan((isKader && profile?.kelurahanId ? profile.kelurahanId : item.kelurahan_id) ?? '')
        || prev.wilayah,
    }))
    setNikInfo(`Memakai peserta terdaftar: ${item.full_name} (${item.nik || 'NIK belum diisi'}).`)
    setParticipantQuery('')
    setParticipantResults([])
  }

  // NIK opsional / disarankan; bila diisi 16 digit dan sudah ada di master peserta, data lama dipakai ulang.
  async function checkNik(nik: string) {
    setNikInfo('')
    if (!/^\d{16}$/.test(nik) || !supabase) return
    try {
      let nikQuery = supabase
        .from('posyandu_participants')
        .select('id, full_name, kk_number')
        .eq('nik', nik)
      if (isKader && profile?.kelurahanId) nikQuery = nikQuery.eq('kelurahan_id', profile.kelurahanId)
      if (isKader && profile?.rwId) nikQuery = nikQuery.eq('rw_id', profile.rwId)
      const { data, error: nikError } = await nikQuery.limit(1)
      if (nikError) throw nikError
      const found = (data as Record<string, any> | undefined)?.[0]
      if (!found || found.id === formData.participant_id) return
      setFormData((prev) => ({ ...prev, participant_id: found.id, full_name: prev.full_name || found.full_name, kk_number: prev.kk_number || found.kk_number || '' }))
      setNikInfo(`NIK sudah terdaftar atas nama ${found.full_name} — data peserta lama akan dipakai ulang.`)
    } catch (err) {
      console.error('Cek NIK gagal:', err)
    }
  }

  // ---------- Form pemeriksaan ----------
  function openForm(item?: Record<string, any>) {
    setError('')
    setNikInfo('')
    setDuplicateSourceLabel('')
    setFocusExamDate(false)
    setParticipantQuery('')
    setParticipantResults([])
    if (!item) {
      setEditing(null)
      const base = emptyPosyanduForm()
      if (isKader && profile?.kelurahanId) {
        base.kelurahan_id = profile.kelurahanId
        base.wilayah = wilayahFromKelurahan(profile.kelurahanId)
        base.rw_id = profile.rwId ?? ''
        base.rt_id = kaderDefaultRtId
        // Satu-satunya posyandu yang dipetakan ke kader ini dipilih otomatis.
        const ownPosyandu = posyanduList.filter((p) => p.kader_id === profile.id && (!base.wilayah || p.wilayah === base.wilayah))
        if (ownPosyandu.length === 1) base.posyandu_id = ownPosyandu[0].id
      }
      setFormData(base)
      setFormOpen(true)
      return
    }
    const participant = participantsById.get(item.participant_id)
    setEditing({ id: item.id, participantId: item.participant_id })
    const savedActivity = Array.isArray(item.physical_activities) ? item.physical_activities[0] : null
    setFormData({
      ...emptyPosyanduForm(),
      ...item,
      participant_id: item.participant_id,
      nik: participant?.nik ?? '',
      full_name: participant?.full_name ?? '',
      kk_number: participant?.kk_number ?? '',
      birth_date: participant?.birth_date ?? '',
      phone: participant?.phone ?? '',
      gender: participant?.gender ?? '',
      education_level: participant?.education_level ?? '',
      occupation: participant?.occupation ?? '',
      blood_type: participant?.blood_type ?? '',
      physical_activity_codes: posyanduActivityCodes(savedActivity),
      physical_activity_status: savedActivity?.status ?? '',
      physical_activity_days: savedActivity?.days ?? '',
      physical_activity_note: savedActivity?.note ?? '',
      ptm_family_history: posyanduTextList(item.ptm_family_history),
      ptm_self_history: posyanduTextList(item.ptm_self_history),
    })
    if (participant) setNikInfo(`Memakai peserta terdaftar: ${participant.full_name} (${participant.nik || 'NIK belum diisi'}).`)
    setFormOpen(true)
  }

  function validateForm(): string {
    // Seksi 1 (Identitas & Lokasi) wajib. Seksi 2–9 opsional agar pemeriksaan
    // bisa disimpan meski data kesehatan belum lengkap.
    if (!String(formData.exam_date ?? '').trim()) return 'Tanggal pemeriksaan wajib diisi.'
    if (!String(formData.kelurahan_id ?? '').trim()) return 'Wilayah Posyandu/Kelurahan wajib dipilih.'
    if (!String(formData.wilayah ?? '').trim()) return 'Kelurahan tersebut belum terdaftar sebagai wilayah posyandu (Padasuka/Setiamanah). Pilih kelurahan lain atau daftarkan dulu lewat tab Master Posyandu.'
    if (!String(formData.posyandu_id ?? '').trim()) return 'Nama posyandu wajib dipilih.'
    if (!String(formData.full_name ?? '').trim()) return 'Nama lengkap wajib diisi.'
    const nik = String(formData.nik ?? '').trim()
    if (nik && !/^\d{16}$/.test(nik)) return 'NIK harus terdiri dari 16 digit angka (atau kosongkan bila tidak diketahui).'
    const birthDate = String(formData.birth_date ?? '').trim()
    if (birthDate && posyanduAgeParts(birthDate, String(formData.exam_date ?? '').trim() || new Date().toISOString().split('T')[0]) === null) {
      return 'Tanggal lahir tidak boleh melebihi tanggal pemeriksaan.'
    }
    if (formData.uses_glasses === 'Ya' && String(formData.glasses_power ?? '').trim() !== '' && posyanduNumber(formData.glasses_power) === null) {
      return 'Ukuran kacamata harus berupa angka yang valid.'
    }
    const lilaValue = posyanduNumber(formData.arm_cm)
    if (String(formData.arm_cm ?? '').trim() !== '' && (lilaValue === null || lilaValue < 0)) {
      return 'LILA (Lingkar Lengan Atas) harus berupa angka 0 atau lebih.'
    }
    return ''
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const problem = validateForm()
    if (problem) {
      setError(problem)
      scrollToFormSection(formSectionForError(problem))
      return
    }
    setError('')
    setSubmitting(true)
    try {
      // 1) Peserta — pakai baris lama bila NIK sudah ada, kalau belum buat baru.
      let participantId = String(formData.participant_id ?? '')
      const participantPayload = pickPosyanduFields(formData, POSYANDU_PARTICIPANT_COLUMNS)
      if (participantId) {
        const { error: updateParticipantError } = await supabase
          .from('posyandu_participants').update(participantPayload).eq('id', participantId)
        if (updateParticipantError) throw updateParticipantError
      } else {
        const nikValue = String(participantPayload.nik ?? '').trim()
        let found: { id: string } | undefined
        if (nikValue) {
          let existingQuery = supabase
            .from('posyandu_participants').select('id').eq('nik', nikValue)
          if (isKader && profile?.kelurahanId) existingQuery = existingQuery.eq('kelurahan_id', profile.kelurahanId)
          if (isKader && profile?.rwId) existingQuery = existingQuery.eq('rw_id', profile.rwId)
          const { data: existing, error: findError } = await existingQuery.limit(1)
          if (findError) throw findError
          found = (existing as { id: string }[] | null)?.[0]
        }
        if (found) {
          participantId = found.id
          const { error: reuseError } = await supabase
            .from('posyandu_participants').update(participantPayload).eq('id', participantId)
          if (reuseError) throw reuseError
        } else {
          const { data: created, error: insertParticipantError } = await supabase
            .from('posyandu_participants')
            .insert({ ...participantPayload, created_by: profile?.id ?? null })
            .select('id').single()
          if (insertParticipantError || !created) throw insertParticipantError ?? new Error('Gagal menyimpan peserta')
          participantId = created.id
        }
      }

      // 2) Pemeriksaan — record baru (INSERT) atau perbarui yang sedang diedit.
      const agePartsForExam = posyanduAgeParts(
        String(formData.birth_date ?? ''),
        String(formData.exam_date ?? '') || new Date().toISOString().split('T')[0],
      )
      const isElderlyForExam = agePartsForExam ? agePartsForExam.years >= 60 : false
      const isUnder60ForExam = agePartsForExam ? agePartsForExam.years < 60 : false
      const examPayload = {
        ...pickPosyanduFields(formData, POSYANDU_EXAM_COLUMNS),
        // Pola sama seperti seksi Olahraga: jawaban utama disimpan pada
        // `status`; rincian aktivitas hanya diisi bila status = "Ya".
        physical_activities: formData.physical_activity_status
          ? [{
              codes: formData.physical_activity_status === 'Ya' ? ((formData.physical_activity_codes as string[]) ?? []) : [],
              // `code` pertama disimpan agar pembaca lama tetap menampilkan sesuatu.
              code: formData.physical_activity_status === 'Ya' ? (((formData.physical_activity_codes as string[]) ?? [])[0] ?? '') : '',
              status: formData.physical_activity_status,
              days: formData.physical_activity_status === 'Ya' ? (formData.physical_activity_days ?? '') : '',
              note: formData.physical_activity_status === 'Lainnya' ? (formData.physical_activity_note ?? '') : '',
            }]
          : [],
        // Umur disimpan sebagai snapshot saat pemeriksaan agar riwayat tetap akurat.
        age_years: agePartsForExam?.years ?? null,
        age_months: agePartsForExam?.months ?? null,
        age_days: agePartsForExam?.days ?? null,
        // Kacamata: jenis & ukuran hanya aktif bila "Ya"; bila "Tidak" dikosongkan.
        glasses_type: formData.uses_glasses === 'Ya' ? (formData.glasses_type || null) : null,
        glasses_power: formData.uses_glasses === 'Ya' ? posyanduNumber(formData.glasses_power) : null,
        // Lansia: <60 tahun otomatis "D"; >=60 tahun pilihan A/B/C (D tidak dipilih).
        independence_level: isUnder60ForExam
          ? 'D'
          : isElderlyForExam
            ? (['A', 'B', 'C'].includes(String(formData.independence_level ?? '')) ? String(formData.independence_level) : null)
            : (formData.independence_level || null),
        elderly_screening_result: isElderlyForExam ? (formData.elderly_screening_result || null) : null,
        participant_id: participantId,
        created_by: profile?.id ?? null,
      }
      if (editing) {
        const { error: updateExamError } = await supabase
          .from('posyandu_examinations').update(examPayload).eq('id', editing.id)
        if (updateExamError) throw updateExamError
      } else {
        const { error: insertExamError } = await supabase.from('posyandu_examinations').insert(examPayload)
        if (insertExamError) throw insertExamError
      }

      setFormOpen(false)
      setEditing(null)
      await loadAll()
    } catch (err) {
      console.error('Simpan pemeriksaan posyandu gagal:', err)
      const raw = err instanceof Error ? err.message : (err as { message?: string })?.message ?? 'kesalahan tidak diketahali'
      setError(raw.includes('duplicate') || raw.includes('posyandu_participants_nik')
        ? 'NIK tersebut sudah terdaftar untuk peserta lain.'
        : `Gagal menyimpan: ${raw}`)
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteExam(item: Record<string, any>) {
    if (!supabase) return
    const name = participantsById.get(item.participant_id)?.full_name || 'peserta ini'
    if (!window.confirm(`Hapus pemeriksaan ${name} tanggal ${item.exam_date}? Data peserta tidak ikut terhapus.`)) return
    try {
      const { error: deleteError } = await supabase.from('posyandu_examinations').delete().eq('id', item.id)
      if (deleteError) throw deleteError
      setSelectedExamIds((prev) => prev.filter((id) => id !== item.id))
      setViewExam((prev) => (prev?.id === item.id ? null : prev))
      await loadAll()
    } catch (err) {
      window.alert(`Gagal menghapus: ${err instanceof Error ? err.message : 'koneksi bermasalah'}`)
    }
  }

  // ---------- Daftar mengikuti pola Entry Data: seleksi, duplikat, hapus massal ----------
  const canBulkDeleteExams = profile?.role === 'super_admin'

  function toggleSelectExam(examId: string) {
    setNotice(null)
    setSelectedExamIds((prev) => prev.includes(examId) ? prev.filter((id) => id !== examId) : [...prev, examId])
  }

  function toggleSelectExamPage() {
    setNotice(null)
    const pageIds = pageExams.map((item) => item.id)
    setSelectedExamIds((prev) => pageAllSelected
      ? prev.filter((id) => !pageIds.includes(id))
      : Array.from(new Set([...prev, ...pageIds])))
  }

  function clearExamSelection() {
    setSelectedExamIds([])
    setBulkConfirmOpen(false)
    setBulkConfirmText('')
    setNotice(null)
  }

  // Duplicate: salin 1 pemeriksaan terpilih ke form baru (tanggal hari ini
  // disorot & difokuskan). editing tetap null → Simpan selalu INSERT.
  function duplicateSelectedExam() {
    if (selectedExamIds.length === 0) {
      setNotice({ kind: 'warn', text: 'Belum ada data dipilih. Centang tepat 1 baris pada tabel, lalu klik Duplicate.' })
      return
    }
    if (selectedExamIds.length > 1) {
      setNotice({
        kind: 'warn',
        text: `Duplicate hanya dapat dilakukan untuk 1 data dalam satu proses. Saat ini terpilih ${selectedExamIds.length} baris — lepas centang sampai tersisa 1.`,
      })
      return
    }
    const source = exams.find((item) => item.id === selectedExamIds[0])
    if (!source) {
      setNotice({ kind: 'warn', text: 'Data terpilih tidak ditemukan di daftar. Muat ulang daftar, lalu pilih kembali.' })
      return
    }
    const participant = participantsById.get(source.participant_id)
    const savedActivity = Array.isArray(source.physical_activities) ? source.physical_activities[0] : null
    setEditing(null)
    setError('')
    setFormData({
      ...emptyPosyanduForm(),
      ...source,
      id: undefined,
      exam_date: defaultFilterEnd(),
      participant_id: source.participant_id,
      nik: participant?.nik ?? '',
      full_name: participant?.full_name ?? '',
      kk_number: participant?.kk_number ?? '',
      birth_date: participant?.birth_date ?? '',
      phone: participant?.phone ?? '',
      gender: participant?.gender ?? '',
      education_level: participant?.education_level ?? '',
      occupation: participant?.occupation ?? '',
      blood_type: participant?.blood_type ?? '',
      physical_activity_codes: posyanduActivityCodes(savedActivity),
      physical_activity_status: savedActivity?.status ?? '',
      physical_activity_days: savedActivity?.days ?? '',
      physical_activity_note: savedActivity?.note ?? '',
      ptm_family_history: posyanduTextList(source.ptm_family_history),
      ptm_self_history: posyanduTextList(source.ptm_self_history),
    })
    setNikInfo(participant ? `Memakai peserta terdaftar: ${participant.full_name} (${participant.nik}).` : '')
    setDuplicateSourceLabel(`${participant?.full_name || 'peserta ini'} · ${source.exam_date}`)
    setFocusExamDate(true)
    setParticipantQuery('')
    setParticipantResults([])
    setSelectedExamIds([])
    setNotice(null)
    setFormOpen(true)
  }

  // Hapus massal hanya super_admin, wajib panel konfirmasi ketik "HAPUS"
  // (sama seperti Entry Data). Data peserta tidak ikut terhapus.
  async function deleteSelectedExams() {
    if (!canBulkDeleteExams || selectedExamIds.length === 0 || !supabase) return
    if (!bulkConfirmOpen || bulkConfirmText.trim().toUpperCase() !== 'HAPUS') {
      setBulkConfirmOpen(true)
      return
    }
    setBulkConfirmOpen(false)
    setBulkConfirmText('')
    setBulkDeleting(true)
    const ids = [...selectedExamIds]
    const failures: string[] = []
    try {
      for (let i = 0; i < ids.length; i += 100) {
        const batch = ids.slice(i, i + 100)
        const { error: deleteError } = await supabase.from('posyandu_examinations').delete().in('id', batch)
        if (deleteError) failures.push(deleteError.message)
      }
    } catch (err) {
      failures.push(err instanceof Error ? err.message : 'koneksi bermasalah')
    } finally {
      setBulkDeleting(false)
    }
    setSelectedExamIds([])
    setViewExam(null)
    if (failures.length > 0) window.alert(`Sebagian gagal menghapus: ${failures.join('; ')}`)
    await loadAll()
  }

  // ---------- Master posyandu ----------
  function openMasterForm(item?: Record<string, any>) {
    setMasterEditing(item ?? null)
    setMasterName(item?.name ?? '')
    setMasterWilayah(item?.wilayah ?? '')
    setMasterKaderId(item?.kader_id ?? '')
    setMasterFormOpen(true)
    setError('')
    // Langsung lompat ke form edit/tambah — user biasanya sedang berada di
    // posisi tabel, jadi tanpa scroll manual form tetap terlihat di layar.
    // Catatan: behavior 'smooth' tidak berfungsi pada container .content milik
    // aplikasi ini (scroll tetap tertahan), jadi dipakai scroll langsung.
    window.setTimeout(() => {
      masterFormRef.current?.scrollIntoView({ block: 'start' })
      masterFormRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
    }, 50)
  }

  async function submitMaster(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const name = masterName.trim()
    if (!name) { setError('Nama posyandu wajib diisi.'); return }
    if (!masterWilayah) { setError('Wilayah posyandu wajib dipilih.'); return }
    setSubmitting(true)
    setError('')
    try {
      if (masterEditing) {
        const { error: updateError } = await supabase
          .from('posyandu').update({ name, wilayah: masterWilayah, kader_id: masterKaderId || null }).eq('id', masterEditing.id)
        if (updateError) throw updateError
      } else {
        const { error: insertError } = await supabase
          .from('posyandu').insert({ name, wilayah: masterWilayah, kader_id: masterKaderId || null, created_by: profile?.id ?? null })
        if (insertError) throw insertError
      }
      setMasterFormOpen(false)
      setMasterEditing(null)
      // Tampilkan semua lagi agar posyandu yang baru disimpan langsung terlihat.
      setMasterSearch('')
      setMasterWilayahFilter('')
      setPosyanduList(sortPosyanduNatural(await fetchAllRows<Record<string, any>>('posyandu', '*', undefined, { column: 'name', ascending: true })))
    } catch (err) {
      const message = err instanceof Error ? err.message : (err as { message?: string })?.message ?? 'kesalahan tidak diketahali'
      setError(message.includes('idx_posyandu_wilayah_name') || message.includes('duplicate')
        ? 'Nama posyandu tersebut sudah ada di wilayah itu.'
        : `Gagal menyimpan posyandu: ${message}`)
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteMaster(item: Record<string, any>) {
    if (!supabase) return
    if (!window.confirm(`Hapus posyandu "${item.name}"? Pemeriksaan yang memakainya tetap tersimpan.`)) return
    try {
      const { error: deleteError } = await supabase.from('posyandu').delete().eq('id', item.id)
      if (deleteError) throw deleteError
      setPosyanduList(sortPosyanduNatural(await fetchAllRows<Record<string, any>>('posyandu', '*', undefined, { column: 'name', ascending: true })))
    } catch (err) {
      window.alert(`Gagal menghapus: ${err instanceof Error ? err.message : 'koneksi bermasalah'}`)
    }
  }

  function exportExcel() {
    if (filteredExams.length === 0) { window.alert('Tidak ada data pemeriksaan untuk diexport.'); return }
    const header = [
      'No', 'Tanggal', 'Sasaran Pasien', 'Wilayah', 'Posyandu', 'Kelurahan', 'RW', 'RT', 'Nama', 'No. KK', 'NIK', 'Tanggal Lahir', 'Umur', 'Jenis Kelamin', 'Pendidikan', 'Pekerjaan', 'Golongan Darah', 'No. Telp/HP', 'Alamat',
      'BB (kg)', 'TB (cm)', 'LP (cm)', 'LiLA (cm)', 'Sistolik', 'Diastolik', 'Gula Darah', 'Kolesterol', 'Asam Urat',
      'Status Kawin', 'Hamil', 'Merokok', 'Riwayat Batuk', 'Olahraga', 'Karies Gigi',
      'Riwayat PTM Keluarga', 'Riwayat PTM Diri Sendiri',
      'Gula Berlebih', 'Garam Berlebih', 'Lemak Berlebih', 'Kurang Makan Buah Sayur', 'Konsumsi Alkohol',
      'Menggunakan Kacamata', 'Jenis Kacamata', 'Ukuran Kacamata',
      'Gangguan Pendengaran Kiri', 'Gangguan Pendengaran Kanan', 'Edukasi',
      'Tingkat Kemandirian', 'Hasil Skrining Sekilas',
      // Kolom detail tambahan (melengkapi seluruh seksi form)
      'Jenis Gula Darah', 'Ket. Gula Darah', 'Rencana Hamil', 'KB', 'Ket. KB',
      'Batang/Hari', 'Jenis Rokok', 'Ada Perokok di Rumah', 'Lokasi Merokok',
      'Riwayat Kolesterol Tinggi', 'Kusta', 'Ket. Kusta', 'Penyakit Kulit', 'Ket. Kulit', 'TB Baru', 'Ket. TB',
      'Aktivitas Fisik', 'Hari Aktivitas', 'Ket. Aktivitas',
      'Berjalan Kaki', 'Kali Jalan/Minggu', 'Ket. Berjalan',
      'Jenis Olahraga', 'Hari Olahraga', 'Ket. Olahraga',
      'Jml Karies', 'Ket. Karies', 'Gigi Hilang', 'Jml Gigi Hilang', 'Ket. Gigi Hilang',
      'Gigi Goyang', 'Jml Gigi Goyang', 'Ket. Gigi Goyang',
    ]
    const rows = filteredExams.map((item, index) => {
      const participant = participantsById.get(item.participant_id)
      const activity = Array.isArray(item.physical_activities) ? item.physical_activities[0] : null
      const activityLabels = posyanduActivityCodes(activity)
        .map((code) => POSYANDU_ACTIVITY_ITEMS.find((a) => a.code === code)?.label ?? code)
        .join(', ')
      return [
        index + 1,
        item.exam_date,
        item.patient_target ?? '',
        item.wilayah,
        posyanduName(item.posyandu_id),
        kelName(item.kelurahan_id),
        item.rw_id ? (rw.find((r) => r.id === item.rw_id)?.name ?? '') : '',
        item.rt_id ? (rt.find((r) => r.id === item.rt_id)?.name ?? '') : '',
        participant?.full_name ?? '',
        participant?.kk_number ?? '',
        participant?.nik ?? '',
        participant?.birth_date ?? '',
        item.age_years !== null && item.age_years !== undefined && item.age_years !== ''
          ? `${item.age_years} Tahun ${item.age_months ?? '-'} Bulan ${item.age_days ?? '-'} Hari`
          : posyanduAgeText(posyanduAgeParts(participant?.birth_date ?? '', item.exam_date ?? '')),
        participant?.gender ?? '',
        participant?.education_level ?? '',
        participant?.occupation ?? '',
        participant?.blood_type ?? '',
        participant?.phone ?? '',
        item.address ?? participant?.address ?? '',
        item.weight_kg ?? '',
        item.height_cm ?? '',
        item.waist_cm ?? '',
        item.arm_cm ?? '',
        item.bp_sistolik ?? '',
        item.bp_diastolik ?? '',
        item.blood_sugar_result ?? '',
        item.cholesterol ?? '',
        item.uric_acid ?? '',
        item.marital_status ?? '',
        item.is_pregnant ?? '',
        item.smoking_status ?? '',
        item.cough_history ?? '',
        item.exercise ?? '',
        item.dental_caries ?? '',
        posyanduListText(item.ptm_family_history),
        posyanduListText(item.ptm_self_history),
        item.excess_sugar ?? '',
        item.excess_salt ?? '',
        item.excess_fat ?? '',
        item.low_fruit_veg ?? '',
        item.alcohol_consumption ?? '',
        item.uses_glasses ?? '',
        item.glasses_type ?? '',
        item.glasses_power ?? '',
        item.hearing_left ?? '',
        item.hearing_right ?? '',
        item.education_given ?? '',
        item.independence_level ? (POSYANDU_INDEPENDENCE_LABELS[String(item.independence_level)] || String(item.independence_level)) : '',
        item.elderly_screening_result ?? '',
        item.blood_sugar_type ?? '',
        item.blood_sugar_note ?? '',
        item.pregnancy_plan ?? '',
        item.kb_usage ?? '',
        item.kb_note ?? '',
        item.cigarettes_per_day ?? '',
        item.cigarette_type ?? '',
        item.household_smoker ?? '',
        item.smoking_location ?? '',
        item.high_cholesterol ?? '',
        item.leprosy ?? '',
        item.leprosy_note ?? '',
        item.skin_disease ?? '',
        item.skin_disease_note ?? '',
        item.new_tb ?? '',
        item.new_tb_note ?? '',
        activityLabels,
        activity?.status === 'Ya' ? (activity.days ?? '') : '',
        activity?.status === 'Lainnya' ? (activity.note ?? '') : '',
        item.walking ?? '',
        item.walking_freq ?? '',
        item.walking_note ?? '',
        Array.isArray(item.exercise_types) ? item.exercise_types.join(', ') : '',
        item.exercise_days ?? '',
        item.exercise_note ?? '',
        item.caries_count ?? '',
        item.caries_note ?? '',
        item.missing_teeth ?? '',
        item.missing_count ?? '',
        item.missing_note ?? '',
        item.loose_teeth ?? '',
        item.loose_count ?? '',
        item.loose_note ?? '',
      ]
    })
    exportToExcel({
      fileName: `posyandu_${defaultFilterEnd()}.xlsx`,
      sheetName: 'Posyandu',
      header,
      rows,
    })
  }

  // ---------- Import massal (template Excel) ----------
  // Parse baris Excel menjadi data siap simpan untuk SEMUA seksi (1–12).
  // Referensi (kelurahan, RW, RT, nama posyandu), enum, angka, dan tanggal
  // divalidasi per baris di sini agar kesalahan tampil SEBELUM ada data
  // tersimpan — pola sama dengan import Entry Data.
  async function parsePosyanduImportRows(rows: unknown[][]): Promise<{ parsed: PosyanduImportRow[]; errors: string[]; warnings: string[] }> {
    const errors: string[] = []
    const warnings: string[] = []
    const header = (rows[0] ?? []).map((h) => String(h ?? '').trim())
    const colIndex: Record<string, number> = {}
    header.forEach((h, i) => { if (h && colIndex[h] === undefined) colIndex[h] = i })
    const missing = POSYANDU_REQUIRED_IMPORT_HEADERS.filter((h) => colIndex[h] === undefined)
    if (missing.length > 0) return { parsed: [], errors: [`Header wajib tidak ditemukan: ${missing.join(', ')}. Kolom lain opsional dan boleh tidak disertakan.`], warnings }
    const unknown = header.filter((h) => h && !POSYANDU_IMPORT_FIELD_BY_HEADER.has(h))
    if (unknown.length > 0) return { parsed: [], errors: [`Header tidak dikenal: ${unknown.join(', ')}. Hapus kolom ini atau gunakan template terbaru.`], warnings }

    const cellOf = (r: unknown[], name: string): unknown => {
      const v = r[colIndex[name]]
      return v === null || v === undefined ? '' : v
    }

    const parsed: PosyanduImportRow[] = []
    const seenNik = new Map<string, number>()
    rows.slice(1).forEach((r, i) => {
      const rowArray = r as unknown[]
      if (rowArray.every((v) => String(v ?? '').trim() === '')) return
      const prefix = `Baris ${i + 2}:`
      let rowError = false

      // Pembaca nilai: kondisi mengikuti aturan tampilan pada form — nilai pada
      // kolom yang tidak relevan diabaikan (dengan peringatan), bukan disimpan.
      const textOf = (name: string, condition?: boolean): string => {
        const raw = cleanImportText(cellOf(rowArray, name))
        if (!raw) return ''
        if (condition === false) { warnings.push(`${prefix} ${name} diabaikan (tidak relevan dengan jawaban utama).`); return '' }
        return raw
      }
      const enumOf = (name: string, condition?: boolean): string => {
        const raw = textOf(name, condition)
        if (!raw) return ''
        const options = POSYANDU_IMPORT_FIELD_BY_HEADER.get(name)?.options ?? []
        const match = options.find((o) => o.toLowerCase() === raw.toLowerCase())
        if (!match) { errors.push(`${prefix} ${name} "${raw}" tidak dikenal. Pilihan: ${options.join(', ')}.`); rowError = true; return '' }
        return match
      }
      const numOf = (name: string, condition?: boolean): number | null => {
        const raw = textOf(name, condition)
        if (!raw) return null
        const spec = POSYANDU_IMPORT_FIELD_BY_HEADER.get(name)
        const value = posyanduNumber(raw)
        if (value === null) { errors.push(`${prefix} ${name} harus berupa angka.`); rowError = true; return null }
        if (spec?.kind === 'integer' && !Number.isInteger(value)) { errors.push(`${prefix} ${name} harus bilangan bulat.`); rowError = true; return null }
        if (spec?.min !== undefined && value < spec.min) { errors.push(`${prefix} ${name} tidak boleh kurang dari ${spec.min}.`); rowError = true; return null }
        if (spec?.max !== undefined && value > spec.max) { errors.push(`${prefix} ${name} tidak boleh lebih dari ${spec.max}.`); rowError = true; return null }
        return value
      }
      const multiOf = (name: string, condition?: boolean): string[] => {
        const raw = textOf(name, condition)
        if (!raw) return []
        const items = POSYANDU_IMPORT_FIELD_BY_HEADER.get(name)?.items ?? []
        const codes: string[] = []
        raw.split(/[;,]/).map((part) => cleanImportText(part)).filter(Boolean).forEach((part) => {
          const item = items.find((it) => it.label.toLowerCase() === part.toLowerCase() || it.code.toLowerCase() === part.toLowerCase())
          if (!item) { errors.push(`${prefix} ${name} "${part}" tidak dikenal. Pilihan: ${items.map((it) => it.label).join(', ')}.`); rowError = true; return }
          if (!codes.includes(item.code)) codes.push(item.code)
        })
        return codes
      }
      const dateOf = (name: string, required: boolean): string => {
        const raw = cleanImportText(cellOf(rowArray, name))
        if (!raw) { if (required) errors.push(`${prefix} ${name} wajib diisi (format YYYY-MM-DD).`); return '' }
        const iso = parseImportDate(raw)
        if (!iso) { errors.push(`${prefix} ${name} tidak valid (format YYYY-MM-DD).`); rowError = true; return '' }
        return iso
      }

      // ===== 1. Data Identitas dan Lokasi =====
      const examDate = dateOf('Tanggal Pemeriksaan', true)
      if (!examDate) return
      const kelName = textOf('Kelurahan')
      const kel = kelurahan.find((k) => cleanImportText(k.name).toLowerCase() === kelName.toLowerCase())
      if (!kel) { errors.push(`${prefix} Kelurahan "${kelName || '-'}" tidak ditemukan.`); return }
      const wilayah = wilayahFromKelurahan(kel.id)
      if (!wilayah) { errors.push(`${prefix} ${kel.name} bukan wilayah posyandu (Padasuka/Setiamanah).`); return }
      if (isKader && profile?.kelurahanId && kel.id !== profile.kelurahanId) { errors.push(`${prefix} di luar wilayah Anda.`); return }

      // RW & RT opsional — kader otomatis memakai pemetaan wilayahnya bila kosong.
      let rwId = ''
      const rwName = textOf('RW')
      if (rwName) {
        const rwInKel = rw.filter((w) => w.kelurahanId === kel.id)
        const rwItem = rwInKel.find((w) => cleanImportText(w.name) === rwName)
          ?? rwInKel.find((w) => normalizeRegionNumber(w.name) === normalizeRegionNumber(rwName))
        if (!rwItem) { errors.push(`${prefix} RW "${rwName}" tidak ditemukan di kelurahan ${kel.name}.`); return }
        if (isKader && profile?.rwId && rwItem.id !== profile.rwId) { errors.push(`${prefix} di luar wilayah Anda.`); return }
        rwId = rwItem.id
      } else if (isKader && profile?.rwId) {
        rwId = profile.rwId
      }
      let rtId = ''
      const rtName = textOf('RT')
      if (rtName) {
        const rtScope = rwId
          ? rt.filter((t) => t.rwId === rwId)
          : rt.filter((t) => rw.find((w) => w.id === t.rwId)?.kelurahanId === kel.id)
        const rtItem = rtScope.find((t) => cleanImportText(t.name) === rtName)
          ?? rtScope.find((t) => normalizeRegionNumber(t.name) === normalizeRegionNumber(rtName))
        if (!rtItem) { errors.push(`${prefix} RT "${rtName}" tidak ditemukan di ${rwId ? 'RW tersebut' : `kelurahan ${kel.name}`}.`); return }
        if (kaderRtIdSet && kaderRtIdSet.size > 0 && !kaderRtIdSet.has(rtItem.id)) { errors.push(`${prefix} di luar wilayah Anda.`); return }
        rtId = rtItem.id
      } else if (isKader) {
        rtId = kaderDefaultRtId
      }

      const posName = textOf('Nama Posyandu')
      const pos = posyanduList.find((p) =>
        p.wilayah === wilayah
        && cleanImportText(p.name).toLowerCase() === posName.toLowerCase()
        && kaderPosyanduVisible(p))
      if (!pos) { errors.push(`${prefix} Nama Posyandu "${posName || '-'}" tidak ditemukan di wilayah ${wilayah}.`); return }

      const fullName = textOf('Nama Lengkap')
      if (!fullName) { errors.push(`${prefix} Nama Lengkap wajib diisi.`); return }
      // NIK opsional / disarankan: kosong diperbolehkan, bila diisi harus 16 digit.
      const nik = cleanImportText(cellOf(rowArray, 'NIK'))
      if (nik && !/^\d{16}$/.test(nik)) { errors.push(`${prefix} NIK harus 16 digit angka (atau kosongkan bila tidak diketahui).`); return }
      const kkNumber = cleanImportText(cellOf(rowArray, 'No. KK')).replace(/\D/g, '')
      if (kkNumber && !/^\d{16}$/.test(kkNumber)) { errors.push(`${prefix} No. KK harus 16 digit angka.`); return }
      const birthDate = dateOf('Tanggal Lahir', false)
      if (birthDate && posyanduAgeParts(birthDate, examDate) === null) {
        errors.push(`${prefix} Tanggal Lahir tidak boleh melebihi tanggal pemeriksaan.`)
        return
      }
      const ageParts = birthDate ? posyanduAgeParts(birthDate, examDate) : null

      const patientTarget = enumOf('Sasaran Pasien')
      const gender = enumOf('Jenis Kelamin')
      const education = enumOf('Status Pendidikan')
      const occupation = enumOf('Pekerjaan')
      const bloodType = enumOf('Golongan Darah')
      const address = textOf('Alamat')
      const phone = textOf('No. Telp')

      // ===== 2. Pemeriksaan Kesehatan =====
      const weight = numOf('Berat Badan (kg)')
      const height = numOf('Tinggi Badan (cm)')
      const waist = numOf('Lingkar Perut (cm)')
      const lila = numOf('LILA (cm)')
      const syst = numOf('Sistolik (mmHg)')
      const diast = numOf('Diastolik (mmHg)')
      const sugarType = enumOf('Pemeriksaan Gula Darah')
      const sugarNote = textOf('Keterangan Gula Darah', sugarType === 'Lainnya')
      const sugarResult = numOf('Hasil Gula Darah (mg/dL)')
      const cholesterol = numOf('Kolesterol (mg/dL)')
      const uric = numOf('Asam Urat (mg/dL)')

      // ===== 3. Status Perkawinan dan Kehamilan =====
      const marital = enumOf('Status Perkawinan')
      const pregnant = enumOf('Sedang Hamil')
      const pregnancyPlan = enumOf('Ada Rencana Hamil', pregnant === 'Tidak')
      const kb = enumOf('Menggunakan KB', pregnant === 'Tidak')
      const kbNote = textOf('Keterangan KB', kb === 'Lainnya')

      // ===== 4. Riwayat Merokok =====
      const smoke = enumOf('Riwayat Merokok')
      const cigs = numOf('Batang per Hari', smoke === 'Merokok')
      const cigType = enumOf('Jenis Rokok', smoke === 'Merokok')
      const household = enumOf('Di Rumah Ada yang Merokok', smoke === 'Merokok')
      const smokeLoc = enumOf('Lokasi Merokok', smoke === 'Merokok' && household === 'Ya')

      // ===== 5. Riwayat Penyakit =====
      const cough = enumOf('Riwayat Batuk')
      const highChol = enumOf('Riwayat Kolesterol Tinggi')
      const leprosy = enumOf('Riwayat Kusta')
      const leprosyNote = textOf('Keterangan Kusta', leprosy === 'Lainnya')
      const skin = enumOf('Riwayat Penyakit Kulit')
      const skinNote = textOf('Keterangan Penyakit Kulit', skin === 'Lainnya')
      const tb = enumOf('Riwayat TB Baru')
      const tbNote = textOf('Keterangan TB Baru', tb === 'Lainnya')
      const ptmFamily = multiOf('Riwayat PTM Pada Keluarga')
      const ptmSelf = multiOf('Riwayat PTM Diri Sendiri')

      // ===== 6. Aktivitas Fisik Harian =====
      const activityStatus = enumOf('Aktivitas Fisik')
      const activityCodes = multiOf('Jenis Aktivitas', activityStatus === 'Ya')
      const activityDays = numOf('Hari Aktivitas per Minggu', activityStatus === 'Ya')
      const activityNote = textOf('Keterangan Aktivitas Fisik', activityStatus === 'Lainnya')

      // ===== 7. Aktivitas Berjalan Kaki =====
      const walking = enumOf('Berjalan Kaki')
      const walkingFreq = numOf('Kali Berjalan per Minggu', walking === 'Ya')
      const walkingNote = textOf('Keterangan Berjalan Kaki', walking === 'Lainnya')

      // ===== 8. Aktivitas Olahraga =====
      const exercise = enumOf('Olahraga')
      const exerciseTypes = multiOf('Jenis Olahraga', exercise === 'Ya')
      const exerciseDays = numOf('Hari Olahraga per Minggu', exercise === 'Ya')
      const exerciseNote = textOf('Keterangan Olahraga', exercise === 'Lainnya' || exerciseTypes.includes('Lainnya'))

      // ===== 9. Pemeriksaan Kesehatan Gigi =====
      const caries = enumOf('Karies Gigi')
      const cariesCount = numOf('Jumlah Karies', caries === 'Ya')
      const cariesNote = textOf('Keterangan Karies', caries === 'Lainnya')
      const missing = enumOf('Gigi Hilang/Dicabut')
      const missingCount = numOf('Jumlah Gigi Hilang', missing === 'Ya')
      const missingNote = textOf('Keterangan Gigi Hilang', missing === 'Lainnya')
      const loose = enumOf('Gigi Goyang')
      const looseCount = numOf('Jumlah Gigi Goyang', loose === 'Ya')
      const looseNote = textOf('Keterangan Gigi Goyang', loose === 'Lainnya')

      // ===== 10. Pola Hidup dan Faktor Risiko =====
      const excessSugar = enumOf('Gula Berlebih')
      const excessSalt = enumOf('Garam Berlebih')
      const excessFat = enumOf('Lemak Berlebih')
      const lowFruitVeg = enumOf('Kurang Makan Buah dan Sayur')
      const alcohol = enumOf('Konsumsi Alkohol')

      // ===== 11. Penglihatan, Pendengaran dan Edukasi =====
      const usesGlasses = enumOf('Menggunakan Kacamata')
      const glassesType = enumOf('Jenis Kacamata', usesGlasses === 'Ya')
      const glassesPower = numOf('Ukuran Kacamata', usesGlasses === 'Ya')
      const hearingLeft = enumOf('Gangguan Pendengaran Telinga Kiri')
      const hearingRight = enumOf('Gangguan Pendengaran Telinga Kanan')
      const educationGiven = enumOf('Edukasi')

      // ===== 12. Pemeriksaan Lansia (mengikuti aturan usia pada form) =====
      let independence = enumOf('Tingkat Kemandirian')
      let screening = enumOf('Hasil Skrining Sekilas')
      if (ageParts) {
        if (ageParts.years < 60) {
          if (independence && independence !== 'D') warnings.push(`${prefix} usia < 60 tahun — Tingkat Kemandirian otomatis D (nilai "${independence}" diabaikan).`)
          independence = 'D'
        } else if (independence === 'D') {
          warnings.push(`${prefix} pilihan D hanya untuk usia < 60 tahun — Tingkat Kemandirian dikosongkan.`)
          independence = ''
        }
        if (screening && ageParts.years < 60) {
          warnings.push(`${prefix} Hasil Skrining Sekilas hanya untuk usia ≥ 60 tahun — nilai diabaikan.`)
          screening = ''
        }
      } else if (screening) {
        warnings.push(`${prefix} Hasil Skrining Sekilas diabaikan karena Tanggal Lahir tidak diisi (usia tidak diketahui).`)
        screening = ''
      }

      // Satu baris dibuang bila ada kesalahan apa pun (semua error baris terkumpul).
      if (rowError) return

      const form: PosyanduForm = {
        ...emptyPosyanduForm(),
        // 1. Identitas & Lokasi
        exam_date: examDate,
        patient_target: patientTarget,
        kelurahan_id: kel.id,
        wilayah,
        rw_id: rwId,
        rt_id: rtId,
        posyandu_id: pos.id,
        address,
        nik,
        full_name: fullName,
        kk_number: kkNumber,
        birth_date: birthDate,
        phone,
        gender,
        education_level: education,
        occupation,
        blood_type: bloodType,
        age_years: ageParts?.years ?? '',
        age_months: ageParts?.months ?? '',
        age_days: ageParts?.days ?? '',
        // 2. Pemeriksaan Kesehatan
        weight_kg: weight ?? '',
        height_cm: height ?? '',
        waist_cm: waist ?? '',
        arm_cm: lila ?? '',
        bp_sistolik: syst ?? '',
        bp_diastolik: diast ?? '',
        blood_sugar_type: sugarType,
        blood_sugar_note: sugarNote,
        blood_sugar_result: sugarResult ?? '',
        cholesterol: cholesterol ?? '',
        uric_acid: uric ?? '',
        // 3. Perkawinan & Kehamilan
        marital_status: marital,
        is_pregnant: pregnant,
        pregnancy_plan: pregnancyPlan,
        kb_usage: kb,
        kb_note: kbNote,
        // 4. Riwayat Merokok
        smoking_status: smoke,
        cigarettes_per_day: cigs ?? '',
        cigarette_type: cigType,
        household_smoker: household,
        smoking_location: smokeLoc,
        // 5. Riwayat Penyakit
        cough_history: cough,
        high_cholesterol: highChol,
        leprosy,
        leprosy_note: leprosyNote,
        skin_disease: skin,
        skin_disease_note: skinNote,
        new_tb: tb,
        new_tb_note: tbNote,
        ptm_family_history: ptmFamily,
        ptm_self_history: ptmSelf,
        // 6. Aktivitas Fisik Harian
        physical_activity_status: activityStatus,
        physical_activity_codes: activityCodes,
        physical_activity_days: activityDays ?? '',
        physical_activity_note: activityNote,
        // 7. Berjalan Kaki
        walking,
        walking_freq: walkingFreq ?? '',
        walking_note: walkingNote,
        // 8. Olahraga
        exercise,
        exercise_types: exerciseTypes,
        exercise_days: exerciseDays ?? '',
        exercise_note: exerciseNote,
        // 9. Gigi
        dental_caries: caries,
        caries_count: cariesCount ?? '',
        caries_note: cariesNote,
        missing_teeth: missing,
        missing_count: missingCount ?? '',
        missing_note: missingNote,
        loose_teeth: loose,
        loose_count: looseCount ?? '',
        loose_note: looseNote,
        // 10. Pola Hidup
        excess_sugar: excessSugar,
        excess_salt: excessSalt,
        excess_fat: excessFat,
        low_fruit_veg: lowFruitVeg,
        alcohol_consumption: alcohol,
        // 11. Penglihatan, Pendengaran & Edukasi
        uses_glasses: usesGlasses,
        glasses_type: glassesType,
        glasses_power: glassesPower ?? '',
        hearing_left: hearingLeft,
        hearing_right: hearingRight,
        education_given: educationGiven,
        // 12. Pemeriksaan Lansia
        independence_level: independence,
        elderly_screening_result: screening,
      }

      if (nik) {
        const prevRow = seenNik.get(nik)
        if (prevRow) warnings.push(`${prefix} NIK ${nik} sama dengan baris ${prevRow} — satu peserta dipakai untuk ${prevRow === i + 1 ? 'dua' : 'beberapa'} pemeriksaan.`)
        else seenNik.set(nik, i + 2)
      }
      parsed.push({ rowNum: i + 2, nik, fullName, form })
    })

    // NIK yang sudah ada di master peserta → pakai data lama (tampilkan peringatan).
    if (parsed.length > 0 && supabase) {
      const niks = [...new Set(parsed.map((p) => p.nik).filter(Boolean))]
      if (niks.length === 0) return { parsed, errors, warnings }
      try {
        let query = supabase.from('posyandu_participants').select('nik, full_name').in('nik', niks)
        if (isKader && profile?.kelurahanId) query = query.eq('kelurahan_id', profile.kelurahanId)
        if (isKader && profile?.rwId) query = query.eq('rw_id', profile.rwId)
        const { data } = await query
        const existing = new Map<string, string>(((data ?? []) as Record<string, any>[]).map((r) => [String(r.nik), String(r.full_name ?? '')]))
        niks.forEach((nik) => {
          const name = existing.get(nik)
          if (name) warnings.push(`NIK ${nik} sudah terdaftar (${name}) — data peserta lama akan dipakai ulang.`)
        })
      } catch {
        // Peringatan bersifat pelengkap; kegagalan lookup tidak menggagalkan parse.
      }
    }
    return { parsed, errors, warnings }
  }

  async function handlePosyanduImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setImportErrors([])
    setImportWarnings([])
    setPendingImport(null)
    try {
      const buf = await file.arrayBuffer()
      // Dibaca dua kali: pass teks (raw:false) menjaga NIK/telepon tetap string
      // (tanpa kehilangan nol depan/precision), pass cellDates menyediakan objek
      // Date untuk kolom tanggal (SheetJS mengubah tanggal menjadi sel tanggal).
      const wb = XLSX.read(buf, { type: 'array', cellDates: true })
      const ws = wb.Sheets['Data'] ?? wb.Sheets[wb.SheetNames[0]]
      if (!ws) { setImportErrors(['Sheet tidak ditemukan di file.']); return }
      const stringRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: false }) as unknown[][]
      const dateRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true }) as unknown[][]
      const DATE_HEADERS = new Set(['Tanggal Pemeriksaan', 'Tanggal Lahir'])
      const rows = stringRows.map((row, ri) => row.map((value, ci) => {
        const name = String(stringRows[0]?.[ci] ?? '').trim()
        if (!DATE_HEADERS.has(name)) return value
        const dateValue = dateRows[ri]?.[ci]
        if (dateValue instanceof Date && !Number.isNaN(dateValue.getTime())) {
          return `${dateValue.getUTCFullYear()}-${String(dateValue.getUTCMonth() + 1).padStart(2, '0')}-${String(dateValue.getUTCDate()).padStart(2, '0')}`
        }
        return dateValue ?? value
      }))
      const { parsed, errors, warnings } = await parsePosyanduImportRows(rows)
      if (errors.length > 0) { setImportErrors(errors); return }
      if (parsed.length === 0) { setImportErrors(['Tidak ada baris data pada file.']); return }
      setImportWarnings(warnings)
      setPendingImport(parsed)
    } catch (err) {
      setImportErrors([err instanceof Error ? `Gagal membaca file: ${err.message}` : 'Gagal membaca file.'])
    } finally {
      if (posyanduImportRef.current) posyanduImportRef.current.value = ''
    }
  }

  async function executePosyanduImport() {
    if (!supabase || !profile || !pendingImport || pendingImport.length === 0) return
    setImporting(true)
    setImportProgress('')
    let saved = 0
    const failed: string[] = []
    try {
      for (let i = 0; i < pendingImport.length; i++) {
        const row = pendingImport[i]
        setImportProgress(`Menyimpan baris ${i + 1} dari ${pendingImport.length}…`)
        try {
          const participantPayload = pickPosyanduFields(row.form, POSYANDU_PARTICIPANT_COLUMNS)
          // Saat NIK sudah ada: hanya kolom TERISI yang ditimpa, supaya baris
          // import berikutnya yang kosong tidak menghapus data peserta lama.
          const patch: Record<string, unknown> = {}
          Object.entries(participantPayload).forEach(([key, value]) => {
            if (key === 'nik') return
            if (value === null || value === undefined || value === '') return
            patch[key] = value
          })
          let participantId = ''
          // Cari peserta existing dengan lingkup yang sama seperti form (kader
          // dibatasi kelurahan/RW-nya); kalau belum ada, buat baru.
          // NIK kosong: cocokkan peserta tanpa NIK dengan nama + tanggal lahir +
          // posyandu yang sama agar import ulang tidak menggandakan peserta.
          const nikValue = String(participantPayload.nik ?? '').trim()
          let findQuery = supabase.from('posyandu_participants').select('id')
          if (nikValue) {
            findQuery = findQuery.eq('nik', nikValue)
          } else {
            findQuery = findQuery
              .eq('nik', '')
              .eq('full_name', participantPayload.full_name)
            if (participantPayload.birth_date) findQuery = findQuery.eq('birth_date', participantPayload.birth_date)
            if (participantPayload.posyandu_id) findQuery = findQuery.eq('posyandu_id', participantPayload.posyandu_id)
          }
          if (isKader && profile.kelurahanId) findQuery = findQuery.eq('kelurahan_id', profile.kelurahanId)
          if (isKader && profile.rwId) findQuery = findQuery.eq('rw_id', profile.rwId)
          const { data: existing, error: findError } = await findQuery.limit(1)
          if (findError) throw findError
          const found = (existing as { id: string }[] | null)?.[0]
          if (found) {
            participantId = found.id
            if (Object.keys(patch).length > 0) {
              const { error: updateError } = await supabase.from('posyandu_participants').update(patch).eq('id', participantId)
              if (updateError) throw updateError
            }
          } else {
            const { data: created, error: insertError } = await supabase
              .from('posyandu_participants')
              .insert({ ...participantPayload, created_by: profile.id })
              .select('id')
              .single()
            if (insertError) {
              const message = String(insertError.message ?? '')
              if (/unique|nik/i.test(message)) throw new Error('NIK sudah terdaftar di luar wilayah Anda — tidak bisa dipakai ulang.')
              throw insertError
            }
            if (!created) throw new Error('Gagal menyimpan peserta.')
            participantId = created.id
          }
          const activityStatus = String(row.form.physical_activity_status ?? '')
          const activityCodes = Array.isArray(row.form.physical_activity_codes) ? (row.form.physical_activity_codes as string[]) : []
          const examPayload = {
            ...pickPosyanduFields(row.form, POSYANDU_EXAM_COLUMNS),
            // Rincian aktivitas disimpan sebagai JSONB — pola sama dengan form.
            physical_activities: activityStatus
              ? [{
                  codes: activityStatus === 'Ya' ? activityCodes : [],
                  code: activityStatus === 'Ya' ? (activityCodes[0] ?? '') : '',
                  status: activityStatus,
                  days: activityStatus === 'Ya' ? String(row.form.physical_activity_days ?? '') : '',
                  note: activityStatus === 'Lainnya' ? String(row.form.physical_activity_note ?? '') : '',
                }]
              : [],
            participant_id: participantId,
            created_by: profile.id,
          }
          const { error: examError } = await supabase.from('posyandu_examinations').insert(examPayload)
          if (examError) throw examError
          saved++
        } catch (rowError) {
          const message = rowError instanceof Error ? rowError.message : 'gagal menyimpan'
          failed.push(`Baris ${row.rowNum} (${row.fullName}${row.nik ? `, NIK ${row.nik}` : ''}): ${message}`)
        }
      }
      await loadAll()
      setPendingImport(null)
      setImportWarnings([])
      if (failed.length > 0) {
        setImportErrors([`Import selesai: ${saved} pemeriksaan tersimpan, ${failed.length} baris gagal.`, ...failed])
      } else {
        window.alert(`Import selesai: ${saved} pemeriksaan tersimpan.`)
      }
    } finally {
      setImporting(false)
      setImportProgress('')
    }
  }

  const filteredExams = exams.filter((item) => {
    if (filterKelurahanId && item.kelurahan_id !== filterKelurahanId) return false
    if (filterRwId && item.rw_id !== filterRwId) return false
    if (filterRtId && item.rt_id !== filterRtId) return false
    if (filterWilayah && item.wilayah !== filterWilayah) return false
    if (filterPosyandu && item.posyandu_id !== filterPosyandu) return false
    // Pencarian bebas: kata kunci mengabaikan rentang tanggal.
    const hasKeyword = searchQuery.trim().length > 0
    if (!hasKeyword && !inISODateRange(item.exam_date, filterStart, filterEnd)) return false
    if (!hasKeyword) return true
    const keyword = searchQuery.toLowerCase()
    const participant = participantsById.get(item.participant_id)
    const kelurahanName = kelurahan.find((k) => k.id === item.kelurahan_id)?.name ?? ''
    const rwName = item.rw_id ? rw.find((r) => r.id === item.rw_id)?.name ?? '' : ''
    const rtName = item.rt_id ? rt.find((r) => r.id === item.rt_id)?.name ?? '' : ''
    return String(participant?.full_name ?? '').toLowerCase().includes(keyword)
      || String(participant?.nik ?? '').includes(keyword)
      || String(participant?.kk_number ?? '').includes(keyword)
      || String(participant?.birth_date ?? '').includes(keyword)
      || String(participant?.phone ?? '').includes(keyword)
      || String(participant?.gender ?? '').toLowerCase().includes(keyword)
      || String(participant?.education_level ?? '').toLowerCase().includes(keyword)
      || String(participant?.occupation ?? '').toLowerCase().includes(keyword)
      || String(participant?.blood_type ?? '').toLowerCase().includes(keyword)
      || String(item.address ?? participant?.address ?? '').toLowerCase().includes(keyword)
      || String(item.exam_date ?? '').includes(keyword)
      || posyanduName(item.posyandu_id).toLowerCase().includes(keyword)
      || String(item.wilayah ?? '').toLowerCase().includes(keyword)
      || kelurahanName.toLowerCase().includes(keyword)
      || rwName.toLowerCase().includes(keyword)
      || rtName.toLowerCase().includes(keyword)
      || String(item.patient_target ?? '').toLowerCase().includes(keyword)
      || posyanduListText(item.ptm_family_history).toLowerCase().includes(keyword)
      || posyanduListText(item.ptm_self_history).toLowerCase().includes(keyword)
      || String(item.excess_sugar ?? '').toLowerCase().includes(keyword)
      || String(item.excess_salt ?? '').toLowerCase().includes(keyword)
      || String(item.excess_fat ?? '').toLowerCase().includes(keyword)
      || String(item.low_fruit_veg ?? '').toLowerCase().includes(keyword)
      || String(item.alcohol_consumption ?? '').toLowerCase().includes(keyword)
      || String(item.uses_glasses ?? '').toLowerCase().includes(keyword)
      || String(item.glasses_type ?? '').toLowerCase().includes(keyword)
      || String(item.hearing_left ?? '').toLowerCase().includes(keyword)
      || String(item.hearing_right ?? '').toLowerCase().includes(keyword)
      || String(item.education_given ?? '').toLowerCase().includes(keyword)
      || String(item.independence_level ?? '').toLowerCase().includes(keyword)
      || String(item.elderly_screening_result ?? '').toLowerCase().includes(keyword)
  })

  // Pagination tabel hasil: 1.000 baris per halaman (pola Entry Data).
  const POSYANDU_PAGE_SIZE = 1000
  const totalPages = Math.max(1, Math.ceil(filteredExams.length / POSYANDU_PAGE_SIZE))
  const safePage = Math.min(tablePage, totalPages)
  const pageStartIndex = (safePage - 1) * POSYANDU_PAGE_SIZE
  const pageExams = filteredExams.slice(pageStartIndex, pageStartIndex + POSYANDU_PAGE_SIZE)
  const pageAllSelected = pageExams.length > 0 && pageExams.every((item) => selectedExamIds.includes(item.id))
  const selectedExamSet = new Set(selectedExamIds)
  const filterRwOptions = kaderRw.filter((item) => !filterKelurahanId || item.kelurahanId === filterKelurahanId)
  const filterRtOptions = kaderRt.filter((item) => (!filterKelurahanId || item.kelurahanId === filterKelurahanId) && (!filterRwId || item.rwId === filterRwId))
  const filterWilayahName = filterKelurahanId
    ? (kelurahan.find((item) => item.id === filterKelurahanId)?.name ?? '')
    : ''
  const filterPosyanduOptions = posyanduList.filter((item) => (!filterWilayahName || item.wilayah.toLowerCase() === filterWilayahName.toLowerCase()) && kaderPosyanduVisible(item))

  // Pencarian bebas master posyandu: menyaring langsung saat mengetik
  // berdasarkan nama, wilayah, atau nama kader (tanpa tombol/trigger tambahan).
  const masterKeyword = masterSearch.trim().toLowerCase()
  const filteredPosyanduList = posyanduList.filter((item) => {
    if (masterWilayahFilter && item.wilayah !== masterWilayahFilter) return false
    // Kader hanya melihat master posyandu di wilayah & mapping dirinya.
    if (isKader && profile?.kelurahanId) {
      const kaderWilayahName = wilayahFromKelurahan(profile.kelurahanId)
      if (kaderWilayahName && item.wilayah !== kaderWilayahName) return false
    }
    if (!kaderPosyanduVisible(item)) return false
    if (!masterKeyword) return true
    const kaderName = item.kader_id ? kaderList.find((k) => k.id === item.kader_id)?.full_name ?? '' : ''
    const kaderUsername = item.kader_id ? kaderList.find((k) => k.id === item.kader_id)?.username ?? '' : ''
    return String(item.name ?? '').toLowerCase().includes(masterKeyword)
      || String(item.wilayah ?? '').toLowerCase().includes(masterKeyword)
      || kaderName.toLowerCase().includes(masterKeyword)
      || kaderUsername.toLowerCase().includes(masterKeyword)
  })

  // ---------- Dashboard CKG & POSBINDU (pola sama seperti modul anak) ----------
  const dashExams = exams.filter((item) => {
    if (dashStart && String(item.exam_date ?? '') < dashStart) return false
    if (dashEnd && String(item.exam_date ?? '') > dashEnd) return false
    if (dashKelurahanId && item.kelurahan_id !== dashKelurahanId) return false
    if (dashRwId && item.rw_id !== dashRwId) return false
    if (dashRtId && item.rt_id !== dashRtId) return false
    if (dashPosyanduId && item.posyandu_id !== dashPosyanduId) return false
    if (dashKaderId && posyanduList.find((p) => p.id === item.posyandu_id)?.kader_id !== dashKaderId) return false
    return true
  })
  const dashPesertaIds = new Set(dashExams.map((i) => i.participant_id).filter(Boolean))
  const dashPosyanduIds = new Set(dashExams.map((i) => i.posyandu_id).filter(Boolean))
  const dashBaru = dashExams.filter((i) => i.patient_target === 'Baru').length
  const dashLama = dashExams.filter((i) => i.patient_target === 'Lama').length
  const dashAgeYearsOf = (item: Record<string, any>): number | null => {
    const snap = posyanduNumber(item.age_years)
    if (snap !== null) return snap
    const birth = participantsById.get(item.participant_id)?.birth_date ?? ''
    return birth && item.exam_date ? (posyanduAgeParts(String(birth), String(item.exam_date))?.years ?? null) : null
  }
  const dashLansia = dashExams.filter((i) => (dashAgeYearsOf(i) ?? -1) >= 60)
  const dashSistTinggi = dashExams.filter((i) => (posyanduNumber(i.bp_sistolik) ?? -1) >= 140).length
  const dashGulaTinggi = dashExams.filter((i) => (posyanduNumber(i.blood_sugar_result) ?? -1) >= 200).length
  const dashPerokok = dashExams.filter((i) => i.smoking_status === 'Merokok').length
  const dashPolaRisiko = dashExams.filter((i) =>
    i.excess_sugar === 'Ya' || i.excess_salt === 'Ya' || i.excess_fat === 'Ya' || i.low_fruit_veg === 'Ya' || i.alcohol_consumption === 'Ya').length
  const dashKacamata = dashExams.filter((i) => i.uses_glasses === 'Ya').length
  const dashPendengaran = dashExams.filter((i) => i.hearing_left === 'Ya' || i.hearing_right === 'Ya').length
  const dashRujuk = dashExams.filter((i) => i.elderly_screening_result === 'Rujuk').length
  const dashLengkapPct = (() => {
    if (dashExams.length === 0) return 0
    const keys = [
      'patient_target', 'gender', 'education_level', 'occupation', 'blood_type',
      'weight_kg', 'height_cm', 'waist_cm', 'arm_cm', 'bp_sistolik', 'bp_diastolik',
      'blood_sugar_type', 'blood_sugar_result', 'cholesterol', 'uric_acid',
      'marital_status', 'is_pregnant', 'smoking_status', 'cough_history', 'high_cholesterol',
      'ptm_family_history', 'ptm_self_history',
      'physical_activities', 'walking', 'exercise', 'dental_caries', 'missing_teeth', 'loose_teeth',
      'excess_sugar', 'excess_salt', 'excess_fat', 'low_fruit_veg', 'alcohol_consumption',
      'uses_glasses', 'hearing_left', 'hearing_right', 'education_given',
      'independence_level', 'elderly_screening_result',
    ]
    const filledOf = (item: Record<string, any>) => keys.filter((k) => {
      const participant = participantsById.get(item.participant_id)
      const value = k in item && item[k] !== '' && item[k] !== null && item[k] !== undefined
        ? item[k]
        : (participant ? participant[k] : undefined)
      return value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0)
    }).length
    const totalFilled = dashExams.reduce((sum, item) => sum + filledOf(item), 0)
    return Math.round((totalFilled / (dashExams.length * keys.length)) * 100)
  })()
  const dashMonths = (() => {
    const start = new Date(`${dashStart || defaultFilterEnd()}T00:00:00`)
    const end = new Date(`${dashEnd || defaultFilterEnd()}T00:00:00`)
    const out: { start: string; label: string; count: number }[] = []
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1)
    while (cursor <= end && out.length < 24) {
      const prefix = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
      out.push({
        start: prefix,
        label: cursor.toLocaleDateString('id-ID', { month: 'short' }),
        count: dashExams.filter((i) => String(i.exam_date ?? '').startsWith(prefix)).length,
      })
      cursor.setMonth(cursor.getMonth() + 1)
    }
    return out
  })()
  const dashMaxMonth = Math.max(1, ...dashMonths.map((m) => m.count))
  const dashBadgeCls = dashExams.length === 0 ? 'neutral' : (dashSistTinggi > 0 || dashGulaTinggi > 0 ? 'warn' : 'ok')
  const dashBadgeLabel = dashExams.length === 0 ? 'BELUM ADA DATA' : (dashSistTinggi > 0 || dashGulaTinggi > 0 ? 'ADA RISIKO TERDETEKSI' : 'TERPANTAU BAIK')
  const dashWilayahName = dashKelurahanId ? (kelurahan.find((k) => k.id === dashKelurahanId)?.name ?? '') : ''
  const dashPosyanduOptions = posyanduList.filter((p) =>
    kaderPosyanduVisible(p) && (!dashWilayahName || p.wilayah.toLowerCase() === dashWilayahName.toLowerCase()))

  // ---------- Widget bentuk pendek ----------
  const textField = (key: string, label: string, props: Record<string, unknown> = {}) => {
    const { className, ...inputProps } = props
    return (
      <label className={typeof className === 'string' ? className : undefined}>
        {label}
        <input value={formData[key] ?? ''} onChange={(e) => set(key, e.target.value)} {...inputProps} />
      </label>
    )
  }
  const numberField = (key: string, label: string, unit?: string, className?: string) => (
    <label className={className}>{label}{unit ? ` (${unit})` : ''}
      <input inputMode="decimal" placeholder="Angka" value={formData[key] ?? ''} onChange={(e) => set(key, e.target.value)} />
    </label>
  )
  const selectField = (key: string, label: string, options: string[], hint = '— pilih —', className?: string) => (
    <label className={className}>{label}
      <select value={formData[key] ?? ''} onChange={(e) => set(key, e.target.value)}>
        <option value="">{hint}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  )
  const yesNo = (key: string, label: string) => selectField(key, label, ['Ya', 'Tidak'], '— pilih —')
  const yesNoLain = (key: string, label: string) => selectField(key, label, ['Ya', 'Tidak', 'Lainnya'], '— pilih —')
  const noteField = (key: string, show: boolean, label = 'Keterangan') => show
    ? textField(key, label, { placeholder: 'Isi keterangan' })
    : null
  // Multi pilihan (checkbox) untuk kolom JSONB array, mis. Riwayat PTM.
  const multiCheckField = (key: string, label: string, options: readonly string[]) => {
    const codes = posyanduTextList(formData[key])
    return (
      <div className="wide">
        <span className="field-title">{label} (boleh pilih lebih dari satu)</span>
        <div className="posyandu-checks" role="group" aria-label={label}>
          {options.map((option) => {
            const checked = codes.includes(option)
            return (
              <label key={option} className="checkbox-label">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => set(key, checked ? codes.filter((c) => c !== option) : [...codes, option])}
                />
                <span>{option}</span>
              </label>
            )
          })}
        </div>
      </div>
    )
  }

  // Umur terhitung otomatis dari tanggal lahir s.d. tanggal pemeriksaan
  // (bila tanggal pemeriksaan kosong, memakai hari ini). Lansia = >= 60 tahun.
  const examAgeParts = posyanduAgeParts(
    String(formData.birth_date ?? ''),
    String(formData.exam_date ?? '') || new Date().toISOString().split('T')[0],
  )
  const examAgeText = posyanduAgeText(examAgeParts)
  const isElderlyPatient = examAgeParts ? examAgeParts.years >= 60 : false
  const isUnder60Patient = examAgeParts ? examAgeParts.years < 60 : false

  if (loading) return <section className="master-page"><div className="empty-state"><span>🩺</span><h2>Memuat data posyandu…</h2></div></section>

  // ==================== FORM PEMERIKSAAN ====================
  if (formOpen) {
    return <section className="master-page posyandu-form-page">
      <form className="entry-form compact-form posyandu-exam-form" onSubmit={handleSubmit} onKeyDown={(e) => moveFocusWithArrows(e, e.currentTarget)}>
        <div className="page-heading">
          <div>
            <p className="eyebrow">POSYANDU</p>
            <h1>{editing ? 'Edit' : duplicateSourceLabel ? 'Duplicate' : 'Tambah'} Pemeriksaan</h1>
            <p>Pendataan identitas dan pemeriksaan kesehatan peserta posyandu.</p>
          </div>
          <button className="secondary" onClick={() => { setFormOpen(false); setError('') }} type="button">← Kembali ke daftar</button>
        </div>
        {error && <div className="error-message">{error}</div>}
        {nikInfo && <div className="duplicate-banner">{nikInfo}</div>}
        {duplicateSourceLabel && (
          <div className="duplicate-banner" role="status">
            <strong>Salinan pemeriksaan {duplicateSourceLabel}.</strong>{' '}
            Seluruh isi pemeriksaan disalin sebagai <strong>pemeriksaan baru</strong> (data sumber tidak diubah).
            Periksa <strong>Tanggal Pemeriksaan</strong> di bawah — sudah terisi tanggal hari ini.
          </div>
        )}

        <nav className="posyandu-form-nav" aria-label="Navigasi bagian formulir">
          <span className="posyandu-form-nav-label">Bagian</span>
          <div className="posyandu-form-nav-links">
            {POSYANDU_FORM_SECTIONS.map((item) => (
              <button
                key={item.id}
                type="button"
                data-posyandu-nav={item.id}
                className={activeFormSection === item.id ? 'active' : ''}
                aria-current={activeFormSection === item.id ? 'true' : undefined}
                onClick={() => scrollToFormSection(item.id)}
              >
                <span>{item.number}</span>{item.label}
              </button>
            ))}
          </div>
        </nav>

        {/*1. Identitas & Lokasi */}
        <section className="form-section posyandu-form-section" id="posyandu-form-identitas">
          <h2 tabIndex={-1}>1. Data Identitas dan Lokasi</h2>
          <div className="form-grid posyandu-identity-grid">
            <div className="wide posyandu-span-12">
              <span className="field-title">Cari peserta terdaftar (NIK atau nama)</span>
              <input
                value={participantQuery}
                onChange={(e) => setParticipantQuery(e.target.value)}
                placeholder="Ketik minimal 2 karakter untuk memakai data yang sudah ada…"
              />
              {participantResults.length > 0 && (
                <ul className="posyandu-result-list">
                  {participantResults.map((item) => (
                    <li key={item.id}>
                      <button onClick={() => useParticipant(item)} type="button">
                        <strong>{item.full_name}</strong> · {item.nik || 'NIK belum diisi'}
                        <small>{item.kk_number ? `KK ${item.kk_number} · ` : ''}{posyanduList.find((p) => p.id === item.posyandu_id)?.name ?? '-'} · {kelurahan.find((k) => k.id === item.kelurahan_id)?.name ?? '-'}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {participantQuery.trim().length >= 2 && participantResults.length === 0 && (
                <small className="auth-info">Peserta tidak ditemukan — data baru akan dibuat.</small>
              )}
            </div>
            {selectField('patient_target', 'Sasaran Pasien', [...POSYANDU_PATIENT_TARGET_OPTIONS], '— pilih —', 'posyandu-span-3')}
            {focusExamDate ? (
              <label className="is-duplicate-field posyandu-span-3">
                Tanggal Pemeriksaan
                <input ref={examDateRef} type="date" value={formData.exam_date ?? ''} onChange={(e) => set('exam_date', e.target.value)} required className="duplicate-date-input" />
                <small className="duplicate-hint">Tanggal hari ini — periksa/ubah dulu sebelum menyimpan.</small>
              </label>
            ) : textField('exam_date', 'Tanggal Pemeriksaan', { type: 'date', required: true, className: 'posyandu-span-3' })}
            <label className="posyandu-span-3">Wilayah Posyandu/Kelurahan
              <select
                value={formData.kelurahan_id ?? ''}
                onChange={(e) => {
                  const id = e.target.value
                  set('kelurahan_id', id)
                  // Wilayah posyandu diturunkan dari kelurahan yang dipilih.
                  set('wilayah', wilayahFromKelurahan(id))
                  set('rw_id', '')
                  set('rt_id', '')
                  set('posyandu_id', '')
                }}
                required
                disabled={isKader && !!profile?.kelurahanId}
              >
                <option value="">Pilih kelurahan</option>
                {kaderKelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="posyandu-span-3">RW
              <select value={formData.rw_id ?? ''} onChange={(e) => { set('rw_id', e.target.value); set('rt_id', '') }} disabled={!formData.kelurahan_id || (isKader && !!profile?.rwId)}>
                <option value="">{formData.kelurahan_id ? 'Pilih RW' : 'Pilih kelurahan dulu'}</option>
                {kaderRw.filter((item) => !formData.kelurahan_id || item.kelurahanId === formData.kelurahan_id).map((item) => <option key={item.id} value={item.id}>RW {item.name}</option>)}
              </select>
            </label>
            <label className="posyandu-span-3">RT
              <select value={formData.rt_id ?? ''} onChange={(e) => set('rt_id', e.target.value)} disabled={!formData.rw_id}>
                <option value="">{formData.rw_id ? 'Pilih RT' : 'Pilih RW dulu'}</option>
                {kaderRt.filter((item) => !formData.rw_id || item.rwId === formData.rw_id).map((item) => <option key={item.id} value={item.id}>RT {item.name}</option>)}
              </select>
            </label>
            <label className="posyandu-span-3">Nama Posyandu
              <select value={formData.posyandu_id ?? ''} onChange={(e) => set('posyandu_id', e.target.value)} disabled={!formData.wilayah} required>
                <option value="">{formData.wilayah ? 'Pilih posyandu' : 'Pilih wilayah/kelurahan dulu'}</option>
                {posyanduOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            {selectField('gender', 'Jenis Kelamin', [...POSYANDU_GENDER_OPTIONS], '— pilih —', 'posyandu-span-3')}
            {selectField('blood_type', 'Golongan Darah', [...POSYANDU_BLOOD_TYPE_OPTIONS], '— pilih —', 'posyandu-span-3')}
            {posyanduOptions.length === 0 && formData.wilayah && (
              <small className="auth-info" style={{ gridColumn: '1 / -1' }}>
                Belum ada posyandu untuk wilayah {formData.wilayah}. Tambahkan lewat tab “Master Posyandu”.
              </small>
            )}
            {textField('full_name', 'Nama Lengkap', { required: true, placeholder: 'Sesuai KTP', className: 'posyandu-span-5' })}
            <label className="posyandu-span-3">No. KK
              <input
                inputMode="numeric"
                maxLength={16}
                placeholder="16 digit angka (opsional)"
                value={formData.kk_number ?? ''}
                onChange={(e) => set('kk_number', e.target.value.replace(/\D/g, '').slice(0, 16))}
              />
            </label>
            <label className="posyandu-span-2">NIK (16 digit, opsional/disarankan)
              <input
                inputMode="numeric"
                maxLength={16}
                placeholder="16 digit angka (opsional)"
                value={formData.nik ?? ''}
                onChange={(e) => set('nik', e.target.value.replace(/\D/g, '').slice(0, 16))}
                onBlur={(e) => void checkNik(e.target.value)}
              />
            </label>
            {textField('birth_date', 'Tanggal Lahir', { type: 'date', className: 'posyandu-span-2' })}
            <label className="posyandu-span-3">Umur
              <input value={examAgeText} readOnly placeholder="Otomatis dari tanggal lahir" style={{ background: 'var(--bg, #f8fafc)' }} />
            </label>
            {selectField('education_level', 'Status Pendidikan', [...POSYANDU_EDUCATION_OPTIONS], '— pilih —', 'posyandu-span-6')}
            {selectField('occupation', 'Pekerjaan', [...POSYANDU_OCCUPATION_OPTIONS], '— pilih —', 'posyandu-span-6')}
            {textField('phone', 'No. Telp/HP', { inputMode: 'tel', placeholder: '08xxxxxxxxxx', className: 'posyandu-span-3' })}
            {textField('address', 'Alamat Lengkap', { placeholder: 'Alamat rumah peserta', className: 'posyandu-span-9' })}
          </div>
        </section>

        {/*2. Pemeriksaan kesehatan */}
        <section className="form-section posyandu-form-section" id="posyandu-form-pemeriksaan">
          <h2 tabIndex={-1}>2. Pemeriksaan Kesehatan</h2>
          <div className="form-grid">
            {numberField('weight_kg', 'Berat Badan', 'kg')}
            {numberField('height_cm', 'Tinggi Badan', 'cm')}
            {numberField('waist_cm', 'Lingkar Perut', 'cm')}
            {numberField('arm_cm', 'Lingkar Lengan Atas (LILA)', 'cm')}
            {numberField('bp_sistolik', 'Tekanan Darah Sistolik', 'mmHg')}
            {numberField('bp_diastolik', 'Tekanan Darah Diastolik', 'mmHg')}
            {selectField('blood_sugar_type', 'Pemeriksaan Gula Darah', ['Sewaktu', 'Puasa', 'Lainnya'], '— pilih —')}
            {noteField('blood_sugar_note', formData.blood_sugar_type === 'Lainnya', 'Jenis pemeriksaan gula darah (Lainnya)')}
            {numberField('blood_sugar_result', 'Hasil Gula Darah', 'mg/dL')}
            {numberField('cholesterol', 'Kolesterol', 'mg/dL')}
            {numberField('uric_acid', 'Asam Urat', 'mg/dL')}
          </div>
        </section>

        {/*3. Perkawinan & kehamilan */}
        <section className="form-section posyandu-form-section" id="posyandu-form-perkawinan">
          <h2 tabIndex={-1}>3. Status Perkawinan dan Kehamilan</h2>
          <div className="form-grid">
            {selectField('marital_status', 'Status Perkawinan', ['Menikah', 'Belum Menikah', 'Cerai Mati', 'Cerai Hidup'], '— pilih —')}
            {yesNo('is_pregnant', 'Sedang Hamil?')}
            {formData.is_pregnant === 'Tidak' && yesNo('pregnancy_plan', 'Ada Rencana Hamil?')}
            {formData.is_pregnant === 'Tidak' && selectField('kb_usage', 'Menggunakan KB?', ['Ya', 'Tidak', 'Lainnya'], '— pilih —')}
            {noteField('kb_note', formData.kb_usage === 'Lainnya', 'Keterangan KB (Lainnya)')}
          </div>
        </section>

        {/*4. Merokok */}
        <section className="form-section posyandu-form-section" id="posyandu-form-merokok">
          <h2 tabIndex={-1}>4. Riwayat Merokok</h2>
          <div className="form-grid">
            {selectField('smoking_status', 'Riwayat Merokok', ['Tidak Pernah Merokok', 'Pernah Merokok (15 Tahun Terakhir)', 'Merokok'], '— pilih —')}
            {formData.smoking_status === 'Merokok' && numberField('cigarettes_per_day', 'Berapa batang rokok per hari?', 'batang')}
            {formData.smoking_status === 'Merokok' && selectField('cigarette_type', 'Jenis Rokok', ['Elektrik', 'Konvensional', 'Keduanya'], '— pilih —')}
            {formData.smoking_status === 'Merokok' && yesNo('household_smoker', 'Di rumah ada yang merokok?')}
            {formData.smoking_status === 'Merokok' && formData.household_smoker === 'Ya'
              && selectField('smoking_location', 'Lokasi merokok', ['Di Dalam Rumah', 'Di Luar Rumah', 'Keduanya'], '— pilih —')}
          </div>
        </section>

        {/*5. Riwayat penyakit */}
        <section className="form-section posyandu-form-section" id="posyandu-form-penyakit">
          <h2 tabIndex={-1}>5. Riwayat Penyakit</h2>
          <div className="form-grid">
            {selectField('cough_history', 'Riwayat Batuk', ['Tidak Pernah', 'Kurang dari 1 Minggu', 'Lebih dari 1 Minggu'], '— pilih —')}
            {yesNo('high_cholesterol', 'Riwayat Kolesterol Tinggi?')}
            {yesNoLain('leprosy', 'Riwayat Kusta?')}
            {noteField('leprosy_note', formData.leprosy === 'Lainnya', 'Keterangan riwayat kusta')}
            {yesNoLain('skin_disease', 'Riwayat Penyakit Kulit?')}
            {noteField('skin_disease_note', formData.skin_disease === 'Lainnya', 'Keterangan penyakit kulit')}
            {yesNoLain('new_tb', 'Riwayat TB Baru?')}
            {noteField('new_tb_note', formData.new_tb === 'Lainnya', 'Keterangan TB baru')}
            {multiCheckField('ptm_family_history', 'Riwayat PTM Pada Keluarga', POSYANDU_PTM_HISTORY_OPTIONS)}
            {multiCheckField('ptm_self_history', 'Riwayat PTM Diri Sendiri', POSYANDU_PTM_HISTORY_OPTIONS)}
          </div>
        </section>

        {/*6. Aktivitas fisik — pola sama seperti seksi 8 (Olahraga) */}
        <section className="form-section posyandu-form-section" id="posyandu-form-aktivitas">
          <h2 tabIndex={-1}>6. Aktivitas Fisik Harian</h2>
          <div className="form-grid">
            {yesNoLain('physical_activity_status', 'Melakukan aktivitas sehari-hari?')}
            {formData.physical_activity_status === 'Ya' && (
              <div className="wide">
                <span className="field-title">Aktivitas sehari-hari (boleh pilih lebih dari satu)</span>
                <div className="posyandu-checks" role="group" aria-label="Aktivitas sehari-hari">
                  {POSYANDU_ACTIVITY_ITEMS.map((item) => {
                    const codes = (formData.physical_activity_codes as string[]) ?? []
                    const checked = codes.includes(item.code)
                    return (
                      <label key={item.code} className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => set('physical_activity_codes', checked
                            ? codes.filter((code) => code !== item.code)
                            : [...codes, item.code])}
                        />
                        <span>{item.label}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
            {formData.physical_activity_status === 'Ya' && (
              <label>Dalam seminggu berapa hari melakukan aktivitas tersebut?
                <input
                  inputMode="numeric"
                  min={1}
                  max={7}
                  placeholder="1–7 hari"
                  value={formData.physical_activity_days ?? ''}
                  onChange={(e) => set('physical_activity_days', e.target.value.replace(/\D/g, '').slice(0, 1))}
                />
              </label>
            )}
            {noteField('physical_activity_note', formData.physical_activity_status === 'Lainnya', 'Keterangan aktivitas sehari-hari')}
          </div>
        </section>

        {/*7. Berjalan kaki */}
        <section className="form-section posyandu-form-section" id="posyandu-form-jalan-kaki">
          <h2 tabIndex={-1}>7. Aktivitas Berjalan Kaki</h2>
          <div className="form-grid">
            {yesNoLain('walking', 'Suka berjalan kaki ke pasar atau tempat kerja?')}
            {formData.walking === 'Ya' && numberField('walking_freq', 'Dalam seminggu berapa kali?', 'kali')}
            {noteField('walking_note', formData.walking === 'Lainnya', 'Keterangan berjalan kaki')}
          </div>
        </section>

        {/*8. Olahraga */}
        <section className="form-section posyandu-form-section" id="posyandu-form-olahraga">
          <h2 tabIndex={-1}>8. Aktivitas Olahraga</h2>
          <div className="form-grid">
            {yesNoLain('exercise', 'Rutin melakukan olahraga?')}
            {formData.exercise === 'Ya' && (
              <div className="wide">
                <span className="field-title">Jenis olahraga (boleh pilih lebih dari satu)</span>
                <div className="posyandu-checks">
                  {[...POSYANDU_EXERCISE_TYPES, 'Lainnya'].map((type) => {
                    const checked = (formData.exercise_types as string[]).includes(type)
                    return (
                      <label key={type} className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => set('exercise_types', checked
                            ? (formData.exercise_types as string[]).filter((t) => t !== type)
                            : [...(formData.exercise_types as string[]), type])}
                        />
                        <span>{type}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
            {formData.exercise === 'Ya' && numberField('exercise_days', 'Dalam seminggu berapa hari berolahraga?', 'hari')}
            {noteField(
              'exercise_note',
              formData.exercise === 'Lainnya' || (formData.exercise_types as string[]).includes('Lainnya'),
              formData.exercise === 'Ya' ? 'Keterangan olahraga lainnya' : 'Keterangan olahraga',
            )}
          </div>
        </section>

        {/*9. Gigi */}
        <section className="form-section posyandu-form-section" id="posyandu-form-gigi">
          <h2 tabIndex={-1}>9. Pemeriksaan Kesehatan Gigi</h2>
          <div className="form-grid">
            {yesNoLain('dental_caries', 'Ada Karies Gigi?')}
            {formData.dental_caries === 'Ya' && numberField('caries_count', 'Jumlah gigi karies', 'gigi')}
            {noteField('caries_note', formData.dental_caries === 'Lainnya', 'Keterangan karies gigi')}
            {yesNoLain('missing_teeth', 'Ada Gigi Hilang atau Dicabut?')}
            {formData.missing_teeth === 'Ya' && numberField('missing_count', 'Jumlah gigi hilang/dicabut', 'gigi')}
            {noteField('missing_note', formData.missing_teeth === 'Lainnya', 'Keterangan gigi hilang')}
            {yesNoLain('loose_teeth', 'Ada Gigi Goyang?')}
            {formData.loose_teeth === 'Ya' && numberField('loose_count', 'Jumlah gigi goyang', 'gigi')}
            {noteField('loose_note', formData.loose_teeth === 'Lainnya', 'Keterangan gigi goyang')}
          </div>
        </section>

        {/*10. Pola hidup & faktor risiko */}
        <section className="form-section posyandu-form-section" id="posyandu-form-pola-hidup">
          <h2 tabIndex={-1}>10. Pola Hidup &amp; Faktor Risiko</h2>
          <div className="form-grid">
            {yesNo('excess_sugar', 'Gula berlebih?')}
            {yesNo('excess_salt', 'Garam berlebih?')}
            {yesNo('excess_fat', 'Lemak berlebih?')}
            {yesNo('low_fruit_veg', 'Kurang makan buah dan sayur?')}
            {yesNo('alcohol_consumption', 'Konsumsi alkohol?')}
          </div>
        </section>

        {/*11. Penglihatan, pendengaran & edukasi */}
        <section className="form-section posyandu-form-section" id="posyandu-form-penglihatan">
          <h2 tabIndex={-1}>11. Penglihatan, Pendengaran &amp; Edukasi</h2>
          <div className="form-grid">
            {yesNo('uses_glasses', 'Menggunakan kacamata?')}
            {formData.uses_glasses === 'Ya' && selectField('glasses_type', 'Jenis Kacamata', [...POSYANDU_GLASSES_TYPE_OPTIONS], '— pilih —')}
            {formData.uses_glasses === 'Ya' && numberField('glasses_power', 'Ukuran Kacamata')}
            {yesNo('hearing_left', 'Gangguan pendengaran telinga kiri?')}
            {yesNo('hearing_right', 'Gangguan pendengaran telinga kanan?')}
            {yesNo('education_given', 'Edukasi?')}
          </div>
        </section>

        {/*12. Pemeriksaan lansia */}
        <section className="form-section posyandu-form-section" id="posyandu-form-lansia">
          <h2 tabIndex={-1}>12. Pemeriksaan Lansia</h2>
          <div className="form-grid">
            {isUnder60Patient ? (
              <label>Tingkat Kemandirian Khusus &gt; 60 Tahun
                <input value="D - Bukan Lansia (< 60 Tahun)" readOnly />
              </label>
            ) : (
              <label>Tingkat Kemandirian Khusus &gt; 60 Tahun
                <select
                  value={isElderlyPatient && !['A', 'B', 'C'].includes(String(formData.independence_level ?? '')) ? '' : (formData.independence_level ?? '')}
                  onChange={(e) => set('independence_level', e.target.value)}
                >
                  <option value="">— pilih —</option>
                  {(isElderlyPatient ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']).map((code) => (
                    <option key={code} value={code}>{POSYANDU_INDEPENDENCE_LABELS[code]}</option>
                  ))}
                </select>
              </label>
            )}
            <label>{isElderlyPatient ? 'Hasil Skrining Sekilas' : 'Hasil Skrining Sekilas (khusus ≥ 60 tahun)'}
              <select
                value={isElderlyPatient ? (formData.elderly_screening_result ?? '') : ''}
                onChange={(e) => set('elderly_screening_result', e.target.value)}
                disabled={!isElderlyPatient}
              >
                <option value="">— pilih —</option>
                {POSYANDU_ELDERLY_SCREENING_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            <small className="auth-info" style={{ gridColumn: '1 / -1' }}>
              {examAgeText
                ? `Umur saat pemeriksaan: ${examAgeText}. ${isUnder60Patient ? 'Usia < 60 tahun: tingkat kemandirian otomatis D dan skrining sekilas tidak aktif.' : 'Usia ≥ 60 tahun: pilih tingkat kemandirian A/B/C dan hasil skrining sekilas.'}`
                : 'Isi tanggal lahir untuk mengaktifkan ketentuan lansia (otomatis D bila < 60 tahun).'}
            </small>
          </div>
        </section>

        <div className="form-actions posyandu-form-actions">
          <button className="secondary" onClick={() => { setFormOpen(false); setError('') }} type="button">Kembali</button>
          <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan…' : 'Simpan Pemeriksaan'}</button>
        </div>
      </form>
    </section>
  }

  // ==================== DAFTAR / MASTER ====================
  return <section className="master-page">
    <div className="page-heading">
      <div>
        <p className="eyebrow">POSYANDU</p>
        <h1>Pendataan & Pemeriksaan Kesehatan CKG & POSBINDU</h1>
        <p>Identitas peserta, pemeriksaan kesehatan, dan master nama posyandu (Padasuka &amp; Setiamanah).</p>
      </div>
      <div className="page-heading-actions" onKeyDown={(e) => moveFocusWithArrows(e, e.currentTarget)}>
        <div className="page-heading-actions-main">
          <button className="secondary" onClick={exportExcel} type="button" disabled={filteredExams.length === 0}>Export Excel</button>
          {tab !== 'master' && (
            <>
              <button className="secondary" onClick={downloadPosyanduImportTemplate} type="button">Download Template</button>
              <button className="secondary" onClick={() => posyanduImportRef.current?.click()} type="button" disabled={importing}>Import Excel</button>
            </>
          )}
        </div>
        {tab !== 'master' && (
          <button className="primary" onClick={() => openForm()} type="button">+ Pemeriksaan Baru</button>
        )}
      </div>
      <input ref={posyanduImportRef} accept=".xlsx,.xls,.csv" onChange={handlePosyanduImportFile} style={{ display: 'none' }} type="file" />
    </div>

    <div className="module-tabs">
      <button className={tab === 'dashboard' ? 'active' : ''} onClick={() => setTab('dashboard')} type="button">Dashboard</button>
      <button className={tab === 'daftar' ? 'active' : ''} onClick={() => setTab('daftar')} type="button">Daftar Pemeriksaan</button>
      {showMasterTab && <button className={tab === 'master' ? 'active' : ''} onClick={() => setTab('master')} type="button">Master Posyandu</button>}
    </div>

    {error && !formOpen && <div className="error-message">{error}</div>}

    {tab === 'dashboard' && (
      <>
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Tanggal Awal
              <input type="date" value={dashStart} onChange={(e) => setDashStart(e.target.value)} />
            </label>
            <label>Tanggal Akhir
              <input type="date" value={dashEnd} onChange={(e) => setDashEnd(e.target.value)} min={dashStart || undefined} />
            </label>
            <label>Wilayah Posyandu/Kelurahan
              <select value={dashKelurahanId} onChange={(e) => { setDashKelurahanId(e.target.value); setDashRwId(''); setDashRtId(''); setDashPosyanduId('') }}
                disabled={isKader && !!profile?.kelurahanId}>
                <option value="">Semua Kelurahan</option>
                {kaderKelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>RW
              <select value={dashRwId} onChange={(e) => { setDashRwId(e.target.value); setDashRtId('') }}
                disabled={!dashKelurahanId || (isKader && !!profile?.rwId)}>
                <option value="">{dashKelurahanId ? 'Semua RW' : 'Pilih kelurahan dulu'}</option>
                {kaderRw.filter((item) => !dashKelurahanId || item.kelurahanId === dashKelurahanId).map((item) => <option key={item.id} value={item.id}>RW {item.name}</option>)}
              </select>
            </label>
            <label>RT
              <select value={dashRtId} onChange={(e) => setDashRtId(e.target.value)} disabled={!dashRwId}>
                <option value="">{dashRwId ? 'Semua RT' : 'Pilih RW dulu'}</option>
                {kaderRt.filter((item) => !dashRwId || item.rwId === dashRwId).map((item) => <option key={item.id} value={item.id}>RT {item.name}</option>)}
              </select>
            </label>
            <label>Nama Posyandu
              <select value={dashPosyanduId} onChange={(e) => setDashPosyanduId(e.target.value)}>
                <option value="">Semua Posyandu</option>
                {dashPosyanduOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>Kader
              <select value={dashKaderId} onChange={(e) => setDashKaderId(e.target.value)} disabled={isKader}>
                <option value="">Semua Kader</option>
                {kaderList.map((item) => <option key={item.id} value={item.id}>{item.full_name || item.username}</option>)}
              </select>
            </label>
            <div className="filter-summary" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                {dashExams.length} pemeriksaan pada periode terpilih
              </span>
              <button className="secondary" type="button"
                onClick={() => {
                  setDashStart(defaultFilterStart()); setDashEnd(defaultFilterEnd())
                  setDashKelurahanId(isKader ? (profile?.kelurahanId ?? '') : '')
                  setDashRwId(isKader ? (profile?.rwId ?? '') : '')
                  setDashRtId(''); setDashPosyanduId(''); setDashKaderId('')
                }}>
                Reset Filter
              </button>
            </div>
          </div>
        </div>

        <div className="stat-grid">
          <article className="stat-card"><span className="stat-icon coral">🩺</span><div><p>Total Pemeriksaan</p><strong>{dashExams.length}</strong><small>Pada periode terpilih</small></div></article>
          <article className="stat-card"><span className="stat-icon teal">👥</span><div><p>Peserta Terperiksa</p><strong>{dashPesertaIds.size}</strong><small>Peserta unik pada periode terpilih</small></div></article>
          <article className="stat-card"><span className="stat-icon green">🆕</span><div><p>Sasaran Baru</p><strong>{dashBaru}</strong><small>Kunjungan sasaran baru</small></div></article>
          <article className="stat-card"><span className="stat-icon blue">♻️</span><div><p>Sasaran Lama</p><strong>{dashLama}</strong><small>Kunjungan sasaran lama</small></div></article>
          <article className="stat-card"><span className="stat-icon purple">🏠</span><div><p>Posyandu Aktif</p><strong>{dashPosyanduIds.size}</strong><small>Posyandu dengan pemeriksaan pada periode</small></div></article>
          <article className="stat-card"><span className="stat-icon gold">👴</span><div><p>Lansia (≥ 60 tahun)</p><strong>{dashLansia.length}</strong><small>Pemeriksaan peserta lansia</small></div></article>
        </div>

        <div className="dash-grid">
          <article className="insight-card">
            <header>
              <span className="insight-icon">🩺</span>
              <h3>CKG &amp; POSBINDU</h3>
              <em className={`badge ${dashBadgeCls}`}>{dashBadgeLabel}</em>
            </header>
            <strong className="insight-value">{dashLengkapPct}<small className="insight-unit">% kelengkapan</small></strong>
            <p className="insight-hint">Rata-rata kolom pemeriksaan terisi pada periode terpilih.</p>
            <ul className="insight-list">
              <li><span>Sistolik ≥ 140 mmHg</span><b>{dashSistTinggi} pemeriksaan</b></li>
              <li><span>Gula darah ≥ 200 mg/dL</span><b>{dashGulaTinggi} pemeriksaan</b></li>
              <li><span>Merokok aktif</span><b>{dashPerokok} pemeriksaan</b></li>
              <li><span>Risiko pola hidup (gula/garam/lemak/buah-sayur/alkohol)</span><b>{dashPolaRisiko} pemeriksaan</b></li>
              <li><span>Menggunakan kacamata</span><b>{dashKacamata} pemeriksaan</b></li>
              <li><span>Gangguan pendengaran</span><b>{dashPendengaran} pemeriksaan</b></li>
              <li><span>Lansia dirujuk (skrining sekilas)</span><b>{dashRujuk} pemeriksaan</b></li>
            </ul>
          </article>

          <article className="chart-card">
            <header>
              <h3>Tren Kunjungan</h3>
              <span className="chart-total">{dashExams.length} pemeriksaan</span>
            </header>
            <p className="chart-hint">Pemeriksaan per bulan pada periode terpilih</p>
            <div className="bar-chart">
              {dashMonths.map((month, index) => (
                <div className="bar-col" key={`ckg-health-month-${month.start}-${index}`} title={`${month.label}: ${month.count} pemeriksaan`}>
                  <span className="bar-num">{month.count}</span>
                  <div className="bar-track"><div className="bar" style={{ height: `${Math.round((month.count / dashMaxMonth) * 100)}%` }} /></div>
                  <span className="bar-label">{month.label}</span>
                </div>
              ))}
            </div>
          </article>
        </div>
      </>
    )}

    {tab === 'daftar' && (
      <>
        {importErrors.length > 0 && (
          <div className="form-section" style={{ borderColor: '#fecaca', marginBottom: '14px' }}>
            <h2>Import dibatalkan — perbaiki dulu ({importErrors.length} masalah)</h2>
            <ul style={{ margin: '12px 0', paddingLeft: '18px', fontSize: '13px', maxHeight: '240px', overflow: 'auto', display: 'grid', gap: '4px' }}>
              {importErrors.slice(0, 30).map((msg, i) => <li key={i} style={{ color: '#b91c1c' }}>{msg}</li>)}
            </ul>
            {importErrors.length > 30 && <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>…dan {importErrors.length - 30} masalah lainnya.</p>}
            <button className="secondary" onClick={() => setImportErrors([])} type="button">Tutup</button>
          </div>
        )}

        {pendingImport && (
          <div className="form-section" style={{ borderColor: 'var(--line)', marginBottom: '14px' }}>
            <h2>Siap menyimpan {pendingImport.length} pemeriksaan</h2>
            <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '4px 0' }}>
              Satu baris = satu pemeriksaan. NIK yang sudah ada di master peserta akan memakai data peserta lama;
              NIK baru otomatis membuat peserta baru. NIK boleh dikosongkan (opsional / disarankan) — peserta tanpa NIK
              dicocokkan berdasarkan nama, tanggal lahir, dan posyandu.
            </p>
            {importWarnings.length > 0 && (
              <ul style={{ margin: '8px 0', paddingLeft: '18px', fontSize: '12.5px', color: '#b45309', maxHeight: '160px', overflow: 'auto', display: 'grid', gap: '3px' }}>
                {importWarnings.slice(0, 10).map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
            {importWarnings.length > 10 && <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>…dan {importWarnings.length - 10} peringatan lainnya.</p>}
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
              <button className="secondary" onClick={() => { setPendingImport(null); setImportWarnings([]) }} disabled={importing} type="button">Batal</button>
              <button className="primary" onClick={() => void executePosyanduImport()} disabled={importing} type="button">
                {importing ? 'Menyimpan…' : `Simpan ${pendingImport.length} Pemeriksaan`}
              </button>
            </div>
            {importing && <p style={{ fontSize: '13px', color: 'var(--accent)', margin: '8px 0 0', fontWeight: 600 }}>{importProgress}</p>}
          </div>
        )}

        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Wilayah Posyandu/Kelurahan
              <select
                value={filterKelurahanId}
                onChange={(e) => { setFilterKelurahanId(e.target.value); setFilterRwId(''); setFilterRtId(''); setFilterPosyandu('') }}
                disabled={isKader && !!profile?.kelurahanId}
              >
                <option value="">{isKader && profile?.kelurahanId ? 'Kelurahan' : 'Semua Kelurahan'}</option>
                {kaderKelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>RW
              <select
                value={filterRwId}
                onChange={(e) => { setFilterRwId(e.target.value); setFilterRtId('') }}
                disabled={!filterKelurahanId || (isKader && !!profile?.rwId)}
              >
                <option value="">{filterKelurahanId ? 'Semua RW' : 'Pilih kelurahan terlebih dahulu'}</option>
                {filterRwOptions.map((item) => <option key={item.id} value={item.id}>RW {item.name}</option>)}
              </select>
            </label>
            <label>RT
              <select value={filterRtId} onChange={(e) => setFilterRtId(e.target.value)} disabled={!filterKelurahanId}>
                <option value="">{filterKelurahanId ? 'Semua RT' : 'Pilih kelurahan terlebih dahulu'}</option>
                {filterRtOptions.map((item) => <option key={item.id} value={item.id}>RT {item.name}</option>)}
              </select>
            </label>
            <label>Nama Posyandu
              <select value={filterPosyandu} onChange={(e) => setFilterPosyandu(e.target.value)} disabled={!filterKelurahanId}>
                <option value="">{filterKelurahanId ? 'Semua Posyandu' : 'Pilih kelurahan terlebih dahulu'}</option>
                {filterPosyanduOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>Tanggal Awal
              <input type="date" value={filterStart} onChange={(e) => setFilterStart(e.target.value)} />
            </label>
            <label>Tanggal Akhir
              <input type="date" value={filterEnd} onChange={(e) => setFilterEnd(e.target.value)} min={filterStart || undefined} />
            </label>
            <label className="posyandu-filter-search">Pencarian
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Cari nama, NIK, tanggal lahir, posyandu, atau tanggal..." />
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {pageExams.length > 0 ? `${pageStartIndex + 1}–${pageStartIndex + pageExams.length} ` : ''}dari {filteredExams.length} data hasil filter{filteredExams.length !== exams.length ? ` (total ${exams.length} data)` : ''}{totalPages > 1 ? ` · Halaman ${safePage} dari ${totalPages}` : ''}
                {searchQuery.trim() && <span style={{ color: '#b45309', fontWeight: 700 }}> · pencarian mengabaikan rentang tanggal</span>}
              </span>
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setFilterKelurahanId(isKader ? (profile?.kelurahanId ?? '') : '')
                  setFilterRwId(isKader ? (profile?.rwId ?? '') : '')
                  setFilterRtId('')
                  setFilterPosyandu('')
                  setFilterWilayah('')
                  setFilterStart(defaultFilterStart())
                  setFilterEnd(defaultFilterEnd())
                }}
              >
                Reset Filter
              </button>
            </div>
            {totalPages > 1 && (
              <div className="filter-pager" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="secondary" type="button" disabled={safePage <= 1} onClick={() => setTablePage(safePage - 1)}>← Sebelumnya</button>
                <span style={{ color: 'var(--muted)' }}>Halaman {safePage} dari {totalPages} (per halaman {POSYANDU_PAGE_SIZE} baris)</span>
                <button className="secondary" type="button" disabled={safePage >= totalPages} onClick={() => setTablePage(safePage + 1)}>Berikutnya →</button>
              </div>
            )}
            {notice && (
              <div
                className={notice.kind === 'warn' ? 'notice notice-warn' : 'notice notice-info'}
                style={{ gridColumn: '1 / -1' }}
                role="status"
              >
                {notice.text}
              </div>
            )}
            <div className="filter-bulk--compact" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', background: selectedExamIds.length > 0 ? '#eff6ff' : 'transparent', border: selectedExamIds.length > 0 ? '1px solid #bfdbfe' : '1px dashed var(--line)' }}>
              <span style={{ fontWeight: 600, color: selectedExamIds.length > 0 ? '#1d4ed8' : 'var(--muted)' }}>
                {selectedExamIds.length === 0
                  ? `Centang 1 baris untuk Duplicate${canBulkDeleteExams ? ' (beberapa baris untuk hapus massal)' : ''}`
                  : selectedExamIds.length === 1
                    ? '1 baris dipilih — siap Duplicate'
                    : `${selectedExamIds.length} baris dipilih (Duplicate butuh tepat 1)`}
              </span>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button className="secondary" type="button" disabled={bulkDeleting || selectedExamIds.length === 0} onClick={clearExamSelection}>Bersihkan Pilihan</button>
                <button
                  className="primary"
                  type="button"
                  onClick={duplicateSelectedExam}
                >
                  {`Duplicate (${selectedExamIds.length})`}
                </button>
                {canBulkDeleteExams && (
                  <button
                    className="secondary"
                    type="button"
                    disabled={bulkDeleting || selectedExamIds.length === 0}
                    onClick={() => void deleteSelectedExams()}
                    style={{ color: '#b91c1c', borderColor: '#fca5a5', fontWeight: 700 }}
                  >
                    {bulkDeleting ? 'Menghapus…' : `Hapus Terpilih (${selectedExamIds.length})`}
                  </button>
                )}
              </div>
            </div>
            {canBulkDeleteExams && bulkConfirmOpen && selectedExamIds.length > 0 && (
              <div style={{ gridColumn: '1 / -1', border: '2px solid #dc2626', background: '#fff', borderRadius: '8px', padding: '14px', display: 'grid', gap: '10px' }}>
                <strong style={{ color: '#b91c1c' }}>Konfirmasi hapus {selectedExamIds.length} pemeriksaan</strong>
                <span style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.5 }}>
                  Pemeriksaan terpilih ikut terhapus dan <strong>tidak bisa dibatalkan</strong>. Data peserta (identitas) tidak ikut terhapus.
                  Ketik <strong>HAPUS</strong> (huruf kapital) pada kolom di bawah untuk melanjutkan.
                </span>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={bulkConfirmText}
                    onChange={(e) => setBulkConfirmText(e.target.value)}
                    placeholder="Ketik HAPUS"
                    autoFocus
                    style={{ flex: '1 1 180px', minWidth: '160px', maxWidth: '260px', padding: '10px 12px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '14px' }}
                  />
                  <button className="secondary" type="button" disabled={bulkDeleting} onClick={() => { setBulkConfirmOpen(false); setBulkConfirmText('') }}>Batal</button>
                  <button
                    className="secondary"
                    type="button"
                    disabled={bulkDeleting || bulkConfirmText.trim().toUpperCase() !== 'HAPUS'}
                    onClick={() => void deleteSelectedExams()}
                    style={{ color: bulkConfirmText.trim().toUpperCase() === 'HAPUS' ? '#fff' : 'var(--muted)', background: bulkConfirmText.trim().toUpperCase() === 'HAPUS' ? '#dc2626' : '#fff', borderColor: '#dc2626', fontWeight: 700 }}
                  >
                    {bulkDeleting ? 'Menghapus…' : 'Ya, Hapus Sekarang'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="data-table-container">
          <table className="data-table posyandu-results-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}>
                  <input
                    type="checkbox"
                    checked={pageAllSelected}
                    onChange={toggleSelectExamPage}
                    aria-label="Pilih semua baris di halaman ini"
                  />
                </th>
                <th style={{ width: '50px' }}>No</th>
                <th>Tanggal</th>
                <th>Nama Peserta</th>
                <th>No. KK</th>
                <th>Posyandu</th>
                <th>Lokasi</th>
                <th>BB (kg)</th>
                <th>TB (cm)</th>
                <th>Tekanan Darah</th>
                <th>Gula Darah</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredExams.length === 0 && (
                <tr><td colSpan={12} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada data yang cocok dengan pencarian/filter yang aktif. Ubah kata kunci atau tanggal, atau klik Reset Filter.</td></tr>
              )}
              {pageExams.map((item, index) => {
                const participant = participantsById.get(item.participant_id)
                const kelurahanName = item.kelurahan_id ? kelurahan.find((k) => k.id === item.kelurahan_id)?.name : undefined
                const rwName = item.rw_id ? rw.find((r) => r.id === item.rw_id)?.name : undefined
                const rtName = item.rt_id ? rt.find((r) => r.id === item.rt_id)?.name : undefined
                const dash = (value: unknown) => (value === null || value === undefined || value === '' ? '-' : String(value))

                return (
                  <Fragment key={item.id}>
                    <tr>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={selectedExamSet.has(item.id)}
                          onChange={() => toggleSelectExam(item.id)}
                          aria-label={`Pilih pemeriksaan ${participant?.full_name || item.exam_date}`}
                        />
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 600 }}>{pageStartIndex + index + 1}</td>
                      <td>{item.exam_date}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{participant?.full_name || '-'}</div>
                        <small style={{ color: 'var(--muted)', fontSize: '11px' }}>
                          NIK: {participant?.nik || '-'}
                        </small>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{participant?.kk_number || '-'}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{posyanduName(item.posyandu_id)}</div>
                        <small style={{ color: 'var(--muted)' }}>{item.wilayah || '-'}</small>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{kelurahanName || '-'}</div>
                        <small style={{ color: 'var(--muted)' }}>
                          {rwName && `RW ${rwName}`} {rtName && `RT ${rtName}`}
                        </small>
                      </td>
                      <td style={{ textAlign: 'center' }}>{dash(item.weight_kg)}</td>
                      <td style={{ textAlign: 'center' }}>{dash(item.height_cm)}</td>
                      <td style={{ textAlign: 'center' }}>{item.bp_sistolik && item.bp_diastolik ? `${item.bp_sistolik}/${item.bp_diastolik}` : '-'}</td>
                      <td style={{ textAlign: 'center' }}>{dash(item.blood_sugar_result)}</td>
                      <td>
                        <div className="entry-actions">
                          <button className="text-button btn-detail" onClick={() => setViewExam(item)} type="button">Detail</button>
                          <button className="text-button btn-edit" onClick={() => openForm(item)} type="button">Edit</button>
                          <button className="text-button btn-delete" onClick={() => void deleteExam(item)} type="button">Hapus</button>
                        </div>
                      </td>
                    </tr>

                  </Fragment>
                )
              })}
            </tbody>
          </table>
          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '16px', flexWrap: 'wrap', borderTop: '1px solid var(--line)' }}>
              <button className="secondary" type="button" disabled={safePage <= 1} onClick={() => { setTablePage(safePage - 1); document.querySelector('.content')?.scrollTo({ top: 0, behavior: 'smooth' }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>← Sebelumnya</button>
              <span style={{ fontSize: '13px', color: 'var(--muted)' }}>Halaman {safePage} dari {totalPages}</span>
              <button className="secondary" type="button" disabled={safePage >= totalPages} onClick={() => { setTablePage(safePage + 1); document.querySelector('.content')?.scrollTo({ top: 0, behavior: 'smooth' }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Berikutnya →</button>
            </div>
          )}
        </div>
        {viewExam && (() => {
          const item = viewExam
          const participant = participantsById.get(item.participant_id)
          const kelName = item.kelurahan_id ? kelurahan.find((k) => k.id === item.kelurahan_id)?.name : undefined
          const rwName = item.rw_id ? rw.find((r) => r.id === item.rw_id)?.name : undefined
          const rtName = item.rt_id ? rt.find((r) => r.id === item.rt_id)?.name : undefined
          const dash = (value: unknown) => (value === null || value === undefined || value === '' ? '-' : String(value))
          const withNote = (value: unknown, note: unknown) => [dash(value), note ? `(${note})` : ''].filter(Boolean).join(' ')
          const activity = Array.isArray(item.physical_activities) ? item.physical_activities[0] : null
          const activityLabels = posyanduActivityCodes(activity)
            .map((code) => POSYANDU_ACTIVITY_ITEMS.find((a) => a.code === code)?.label ?? code)
          const activityText = !activity?.status
            ? '-'
            : activity.status === 'Ya'
              ? `${activityLabels.join(', ') || 'Aktivitas'} — Ya, ${dash(activity.days)} hari/minggu`
              : activity.status === 'Lainnya'
                ? `Lainnya — ${dash(activity.note)}`
                : 'Tidak melakukan aktivitas sehari-hari'
          const exerciseText = !item.exercise
            ? '-'
            : item.exercise === 'Ya'
              ? `${Array.isArray(item.exercise_types) && item.exercise_types.length ? item.exercise_types.join(', ') : '-'} — ${dash(item.exercise_days)} hari/minggu${item.exercise_note ? ` (${item.exercise_note})` : ''}`
              : item.exercise === 'Lainnya'
                ? `Lainnya — ${dash(item.exercise_note)}`
                : 'Tidak'
          const walkingText = !item.walking
            ? '-'
            : item.walking === 'Ya'
              ? `Ya, ${dash(item.walking_freq)} kali/minggu`
              : item.walking === 'Lainnya'
                ? `Lainnya — ${dash(item.walking_note)}`
                : 'Tidak'
          const umurText = item.age_years !== null && item.age_years !== undefined && item.age_years !== ''
            ? `${item.age_years} Tahun ${dash(item.age_months)} Bulan ${dash(item.age_days)} Hari`
            : dash(posyanduAgeText(posyanduAgeParts(participant?.birth_date ?? '', item.exam_date ?? '')))
          const Field = ({ label, value }: any) => (
            <div><span style={{ color: 'var(--muted)', fontSize: '12px' }}>{label}</span><div style={{ fontWeight: 600, fontSize: '13px' }}>{value}</div></div>
          )
          const Section = ({ title, children }: any) => (
            <div style={{ border: '1px solid var(--line)', borderRadius: '10px', padding: '14px', marginBottom: '12px', background: '#fff' }}>
              <strong style={{ display: 'block', marginBottom: '10px' }}>{title}</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px 14px' }}>{children}</div>
            </div>
          )
          return (
            <div className="modal-overlay" onClick={() => setViewExam(null)} role="presentation">
              <div
                className="modal-content"
                onClick={(event) => event.stopPropagation()}
                role="dialog"
                aria-modal="true"
                style={{ maxWidth: '900px', width: '96%', margin: '40px auto', background: 'var(--paper)', borderRadius: '14px', padding: '22px 24px', maxHeight: '86vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start', marginBottom: '14px' }}>
                  <div>
                    <p className="eyebrow" style={{ margin: 0 }}>DETAIL DATA (VIEW ONLY)</p>
                    <h3 style={{ margin: '4px 0 4px' }}>{participant?.full_name || '-'} — {item.exam_date || '-'}</h3>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>
                      NIK: <strong>{participant?.nik || '-'}</strong> · Sasaran: {dash(item.patient_target)} · Posyandu: {posyanduName(item.posyandu_id)} · Lokasi: {kelName || '-'}{rwName ? ` / RW ${rwName}` : ''}{rtName ? ` / RT ${rtName}` : ''}
                    </p>
                  </div>
                  <button className="secondary" onClick={() => setViewExam(null)} type="button">Tutup</button>
                </div>

                <Section title="1. Data Identitas dan Lokasi">
                  <Field label="Sasaran Pasien" value={dash(item.patient_target)} />
                  <Field label="Nama Lengkap" value={dash(participant?.full_name)} />
                  <Field label="No. KK" value={dash(participant?.kk_number)} />
                  <Field label="NIK" value={dash(participant?.nik)} />
                  <Field label="Tanggal Lahir" value={dash(participant?.birth_date)} />
                  <Field label="Umur" value={umurText} />
                  <Field label="Jenis Kelamin" value={dash(participant?.gender)} />
                  <Field label="Golongan Darah" value={dash(participant?.blood_type)} />
                  <Field label="Status Pendidikan" value={dash(participant?.education_level)} />
                  <Field label="Pekerjaan" value={dash(participant?.occupation)} />
                  <Field label="No. Telp/HP" value={dash(participant?.phone)} />
                  <Field label="Alamat" value={dash(item.address || participant?.address)} />
                  <Field label="Posyandu" value={`${posyanduName(item.posyandu_id)} · ${dash(item.wilayah)}`} />
                  <Field label="Wilayah" value={[kelName || '-', rwName ? `RW ${rwName}` : '', rtName ? `RT ${rtName}` : ''].filter(Boolean).join(' · ')} />
                </Section>

                <Section title="2. Pemeriksaan Kesehatan">
                  <Field label="Berat Badan (kg)" value={dash(item.weight_kg)} />
                  <Field label="Tinggi Badan (cm)" value={dash(item.height_cm)} />
                  <Field label="Lingkar Perut (cm)" value={dash(item.waist_cm)} />
                  <Field label="Lingkar Lengan Atas / LILA (cm)" value={dash(item.arm_cm)} />
                  <Field label="Tekanan Darah Sistolik (mmHg)" value={dash(item.bp_sistolik)} />
                  <Field label="Tekanan Darah Diastolik (mmHg)" value={dash(item.bp_diastolik)} />
                  <Field label="Jenis Pemeriksaan Gula Darah" value={withNote(item.blood_sugar_type, item.blood_sugar_note)} />
                  <Field label="Hasil Gula Darah (mg/dL)" value={dash(item.blood_sugar_result)} />
                  <Field label="Kolesterol (mg/dL)" value={dash(item.cholesterol)} />
                  <Field label="Asam Urat (mg/dL)" value={dash(item.uric_acid)} />
                </Section>

                <Section title="3. Status Perkawinan dan Kehamilan">
                  <Field label="Status Perkawinan" value={dash(item.marital_status)} />
                  <Field label="Sedang Hamil" value={dash(item.is_pregnant)} />
                  <Field label="Ada Rencana Hamil" value={dash(item.pregnancy_plan)} />
                  <Field label="Menggunakan KB" value={withNote(item.kb_usage, item.kb_note)} />
                </Section>

                <Section title="4. Riwayat Merokok">
                  <Field label="Status Merokok" value={dash(item.smoking_status)} />
                  <Field label="Batang per Hari" value={dash(item.cigarettes_per_day)} />
                  <Field label="Jenis Rokok" value={dash(item.cigarette_type)} />
                  <Field label="Di Rumah Ada yang Merokok" value={dash(item.household_smoker)} />
                  <Field label="Lokasi Merokok di Rumah" value={dash(item.smoking_location)} />
                </Section>

                <Section title="5. Riwayat Penyakit">
                  <Field label="Riwayat Batuk" value={dash(item.cough_history)} />
                  <Field label="Riwayat Kolesterol Tinggi" value={dash(item.high_cholesterol)} />
                  <Field label="Riwayat Kusta" value={withNote(item.leprosy, item.leprosy_note)} />
                  <Field label="Riwayat Penyakit Kulit" value={withNote(item.skin_disease, item.skin_disease_note)} />
                  <Field label="Riwayat TB Baru" value={withNote(item.new_tb, item.new_tb_note)} />
                  <Field label="Riwayat PTM pada Keluarga" value={dash(posyanduListText(item.ptm_family_history))} />
                  <Field label="Riwayat PTM Diri Sendiri" value={dash(posyanduListText(item.ptm_self_history))} />
                </Section>

                <Section title="6. Aktivitas Fisik Harian">
                  <Field label="Aktivitas Sehari-hari" value={activityText} />
                </Section>

                <Section title="7. Aktivitas Berjalan Kaki">
                  <Field label="Berjalan Kaki" value={walkingText} />
                </Section>

                <Section title="8. Aktivitas Olahraga">
                  <Field label="Olahraga" value={exerciseText} />
                </Section>

                <Section title="9. Pemeriksaan Kesehatan Gigi">
                  <Field label="Karies Gigi" value={item.dental_caries === 'Ya' ? `${dash(item.caries_count)} gigi` : withNote(item.dental_caries, item.caries_note)} />
                  <Field label="Gigi Hilang/Dicabut" value={item.missing_teeth === 'Ya' ? `${dash(item.missing_count)} gigi` : withNote(item.missing_teeth, item.missing_note)} />
                  <Field label="Gigi Goyang" value={item.loose_teeth === 'Ya' ? `${dash(item.loose_count)} gigi` : withNote(item.loose_teeth, item.loose_note)} />
                </Section>

                <Section title="10. Pola Hidup & Faktor Risiko">
                  <Field label="Gula Berlebih" value={dash(item.excess_sugar)} />
                  <Field label="Garam Berlebih" value={dash(item.excess_salt)} />
                  <Field label="Lemak Berlebih" value={dash(item.excess_fat)} />
                  <Field label="Kurang Makan Buah dan Sayur" value={dash(item.low_fruit_veg)} />
                  <Field label="Konsumsi Alkohol" value={dash(item.alcohol_consumption)} />
                </Section>

                <Section title="11. Penglihatan, Pendengaran & Edukasi">
                  <Field label="Menggunakan Kacamata" value={withNote(item.uses_glasses, item.uses_glasses === 'Ya' ? item.glasses_type : '')} />
                  <Field label="Jenis Kacamata" value={item.uses_glasses === 'Ya' ? dash(item.glasses_type) : '-'} />
                  <Field label="Ukuran Kacamata" value={item.uses_glasses === 'Ya' ? dash(item.glasses_power) : '-'} />
                  <Field label="Gangguan Pendengaran Telinga Kiri" value={dash(item.hearing_left)} />
                  <Field label="Gangguan Pendengaran Telinga Kanan" value={dash(item.hearing_right)} />
                  <Field label="Edukasi" value={dash(item.education_given)} />
                </Section>

                <Section title="12. Pemeriksaan Lansia">
                  <Field label="Tingkat Kemandirian" value={item.independence_level ? (POSYANDU_INDEPENDENCE_LABELS[String(item.independence_level)] || dash(item.independence_level)) : '-'} />
                  <Field label="Hasil Skrining Sekilas" value={dash(item.elderly_screening_result)} />
                  <Field label="Umur Saat Pemeriksaan" value={umurText} />
                </Section>
              </div>
            </div>
          )
        })()}
      </>
    )}

    {showMasterTab && tab === 'master' && (
      <>
        <div className="module-header" style={{ marginBottom: '16px' }}>
          <div>
            <h2>Master Nama Posyandu</h2>
            <p>Daftar posyandu per wilayah — dipakai sebagai pilihan pada form pemeriksaan.</p>
          </div>
          {canManageMaster && <button className="primary" onClick={() => openMasterForm()} type="button">+ Tambah Posyandu</button>}
        </div>

        {masterFormOpen && (
          <form className="entry-form compact-form" onSubmit={submitMaster} ref={masterFormRef} style={{ marginBottom: '18px' }}>
            <section className="form-section">
              <h2>{masterEditing ? 'Edit' : 'Tambah'} Posyandu</h2>
              <div className="form-grid">
                <label>Nama Posyandu
                  <input value={masterName} onChange={(e) => setMasterName(e.target.value)} placeholder="Mis. Posyandu Melati" required />
                </label>
                <label>Wilayah
                  <select value={masterWilayah} onChange={(e) => setMasterWilayah(e.target.value)} required>
                    <option value="">Pilih wilayah</option>
                    {POSYANDU_WILAYAH.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label>Nama Kader
                  <KaderSelect
                    kaders={kaderList}
                    value={masterKaderId}
                    onChange={setMasterKaderId}
                    inputId="posyandu-master-kader"
                  />
                  <small className="auth-info">Ketik untuk mencari kader, lalu pilih dari saran yang muncul.</small>
                </label>
              </div>
              <div className="form-actions" style={{ marginTop: '16px' }}>
                <button className="secondary" onClick={() => { setMasterFormOpen(false); setMasterEditing(null) }} type="button">Kembali</button>
                <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan…' : 'Simpan'}</button>
              </div>
            </section>
          </form>
        )}

        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-2 filter-grid--compact">
            <label>Pencarian Bebas
              <input
                type="text"
                value={masterSearch}
                onChange={(e) => setMasterSearch(e.target.value)}
                placeholder="Cari nama posyandu, wilayah, atau nama kader... (langsung menyaring)"
              />
            </label>
            <label>Wilayah
              <select value={masterWilayahFilter} onChange={(e) => setMasterWilayahFilter(e.target.value)}>
                <option value="">Semua Wilayah</option>
                {POSYANDU_WILAYAH.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {filteredPosyanduList.length} dari {posyanduList.length} posyandu
                {masterSearch.trim() && <span style={{ color: '#b45309', fontWeight: 700 }}> · pencarian bebas (langsung menyaring saat mengetik)</span>}
              </span>
              <button
                className="secondary"
                type="button"
                onClick={() => { setMasterSearch(''); setMasterWilayahFilter('') }}
              >
                Reset Pencarian
              </button>
            </div>
          </div>
        </div>

        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr><th style={{ width: '50px' }}>No</th><th>Nama Posyandu</th><th>Wilayah</th><th>Nama Kader</th><th>Jumlah Peserta</th>{canManageMaster && <th>Aksi</th>}</tr>
            </thead>
            <tbody>
              {posyanduList.length === 0 && (
                <tr><td colSpan={canManageMaster ? 6 : 5} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Belum ada posyandu. {canManageMaster && 'Klik “+ Tambah Posyandu” untuk menambahkan.'}</td></tr>
              )}
              {posyanduList.length > 0 && filteredPosyanduList.length === 0 && (
                <tr><td colSpan={canManageMaster ? 6 : 5} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada posyandu yang cocok dengan pencarian/filter. Ubah kata kunci, atau klik Reset Pencarian.</td></tr>
              )}
              {filteredPosyanduList.map((item, index) => (
                <tr key={item.id}>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{index + 1}</td>
                  <td style={{ fontWeight: 500 }}>{item.name}</td>
                  <td>{item.wilayah}</td>
                  <td>{item.kader_id ? (kaderList.find((k) => k.id === item.kader_id)?.full_name ?? '-') : '-'}</td>
                  <td>{participants.filter((p) => p.posyandu_id === item.id).length}</td>
                  {canManageMaster && (
                    <td>
                      <div className="entry-actions">
                        <button className="text-button btn-edit" onClick={() => openMasterForm(item)} type="button">Edit</button>
                        <button className="text-button btn-delete" onClick={() => void deleteMaster(item)} type="button">Hapus</button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )}
  </section>
}

// ==================== Modul CKG & POSYANDU (anak) ====================
// Pendataan sasaran anak: identitas anak/orang tua (master), pengukuran
// pertumbuhan, dan skrining kesehatan yang tersimpan sebagai kunjungan
// (transaksi) terpisah per tanggal ukur. Posyandu & kader memakai master
// existing (tabel posyandu + kader_id).
const CKG_YES_NO = ['Ya', 'Tidak'] as const
// Jawaban Ya/Tidak pada blok Pengukuran Pertumbuhan (Kelas Ibu Balita s/d
// Penyakit Penyerta) disimpan sebagai angka: 1 = Ya, 2 = Tidak.
const CKG_NUM_YES_NO = ['1', '2'] as const
const CKG_NUM_YES_NO_KEYS = [
  'mother_toddler_class', 'has_bpjs', 'clean_water', 'healthy_latrine', 'immunization',
  'household_smoker', 'deworming_history', 'mother_kek_history', 'comorbid',
] as const
/** 1 = Ya, 2 = Tidak. Nilai lama "Ya"/"Tidak" tetap diterima. */
function ckgNumAnswer(value: unknown): string {
  const raw = String(value ?? '').trim().toLowerCase()
  if (raw === '1' || raw === 'ya') return '1'
  if (raw === '2' || raw === 'tidak') return '2'
  return ''
}
/** Tampilan/ekspor: selalu angka 1 atau 2; kosong tetap kosong. */
function ckgNumText(value: unknown): string {
  const num = ckgNumAnswer(value)
  if (num) return num
  return value === null || value === undefined ? '' : String(value)
}
/** Samakan nilai jawaban terangka saat membuka form (edit / duplicate). */
function normalizeCkgNumAnswers<T extends Record<string, any>>(row: T): T {
  const out: Record<string, any> = { ...row }
  for (const key of CKG_NUM_YES_NO_KEYS) out[key] = ckgNumAnswer(out[key])
  return out as T
}
const CKG_GENDER_OPTIONS = ['Laki-laki', 'Perempuan'] as const

const CKG_CHILD_COLUMNS = [
  'parent_id', 'nik', 'full_name', 'birth_date', 'gender', 'child_order',
  'pregnancy_age', 'birth_weight_kg', 'birth_length_cm', 'birth_head_circ_cm',
  'kia', 'kia_small_baby', 'imd',
] as const

const CKG_VISIT_COLUMNS = [
  'child_id', 'exam_date', 'status', 'patient_target', 'wilayah', 'posyandu_id',
  'kelurahan_id', 'rw_id', 'rt_id', 'age_years', 'age_months', 'age_days',
  'body_length_cm', 'measuring_method', 'weight_kg', 'vitamin_a',
  'asi_month_1', 'asi_month_2', 'asi_month_3', 'asi_month_4', 'asi_month_5', 'asi_month_6',
  'arm_cm', 'head_circ_cm', 'mother_toddler_class', 'has_bpjs', 'clean_water',
  'healthy_latrine', 'immunization', 'household_smoker', 'deworming_history',
  'mother_kek_history', 'comorbid',
  'blood_sugar_history', 'disability_status', 'leprosy_status', 'frambusia_status', 'scabies_status',
  'hearing_ability', 'vision_ability', 'cerumen_impaction', 'ear_infection', 'eye_condition',
  'caries_count',
  'cough_status', 'weight_loss_2mo', 'prolonged_fever', 'lethargic',
  'lymph_node_enlargement', 'chest_xray',
] as const

const CKG_NUMERIC_COLUMNS = [
  'child_order',
  'pregnancy_age', 'birth_weight_kg', 'birth_length_cm', 'birth_head_circ_cm',
  'age_years', 'age_months', 'age_days', 'body_length_cm', 'weight_kg',
  'arm_cm', 'head_circ_cm', 'caries_count',
] as const

const CKG_ENUM_COLUMNS = [
  'gender', 'kia', 'kia_small_baby', 'imd',
  'patient_target', 'status', 'wilayah', 'measuring_method', 'vitamin_a',
  'asi_month_1', 'asi_month_2', 'asi_month_3', 'asi_month_4', 'asi_month_5', 'asi_month_6',
  'mother_toddler_class', 'has_bpjs', 'clean_water', 'healthy_latrine', 'immunization',
  'household_smoker', 'deworming_history', 'mother_kek_history', 'comorbid',
  'blood_sugar_history', 'disability_status', 'leprosy_status', 'frambusia_status', 'scabies_status',
  'hearing_ability', 'vision_ability', 'cerumen_impaction', 'ear_infection', 'eye_condition',
  'cough_status', 'weight_loss_2mo', 'prolonged_fever', 'lethargic',
  'lymph_node_enlargement', 'chest_xray',
] as const

// Kolom pengukuran & skrining untuk indikator kelengkapan (belum diisi != "Tidak").
const CKG_MEASUREMENT_KEYS = [
  'body_length_cm', 'measuring_method', 'weight_kg', 'vitamin_a',
  'asi_month_1', 'asi_month_2', 'asi_month_3', 'asi_month_4', 'asi_month_5', 'asi_month_6',
  'arm_cm', 'head_circ_cm', 'mother_toddler_class', 'has_bpjs', 'clean_water',
  'healthy_latrine', 'immunization', 'household_smoker', 'deworming_history',
  'mother_kek_history', 'comorbid',
] as const
const CKG_SCREENING_KEYS = [
  'blood_sugar_history', 'disability_status', 'leprosy_status', 'frambusia_status', 'scabies_status',
  'hearing_ability', 'vision_ability', 'cerumen_impaction', 'ear_infection', 'eye_condition',
  'caries_count',
  'cough_status', 'weight_loss_2mo', 'prolonged_fever', 'lethargic',
  'lymph_node_enlargement', 'chest_xray',
] as const

type CkgAnakForm = Record<string, any>

function emptyCkgAnakForm(): CkgAnakForm {
  const form: CkgAnakForm = {}
  for (const column of CKG_VISIT_COLUMNS) form[column] = ''
  for (const column of CKG_CHILD_COLUMNS) if (!(column in form)) form[column] = ''
  form.exam_date = defaultFilterEnd()
  form.status = 'final'
  form.child_id = ''
  form.parent_id = ''
  form.kk_number = ''
  form.parent_nik = ''
  form.parent_name = ''
  form.parent_phone = ''
  form.address = ''
  return form
}

function pickCkgFields(source: CkgAnakForm, keys: readonly string[]): CkgAnakForm {
  const payload: CkgAnakForm = {}
  for (const key of keys) payload[key] = source[key] ?? ''
  for (const key of CKG_NUMERIC_COLUMNS) if (key in payload) payload[key] = posyanduNumber(payload[key])
  for (const key of ['birth_date', 'exam_date']) if (key in payload && !payload[key]) payload[key] = null
  for (const key of CKG_ENUM_COLUMNS) if (key in payload && (payload[key] === '' || payload[key] === undefined)) payload[key] = null
  for (const key of ['parent_id', 'posyandu_id', 'kelurahan_id', 'rw_id', 'rt_id']) {
    if (key in payload && (payload[key] === '' || payload[key] === undefined)) payload[key] = null
  }
  return payload
}

// Navigasi bagian pada form anak (dipakai untuk lompat antar-seksi).
const CKG_ANAK_FORM_SECTIONS = [
  { id: 'identitas', number: 1, label: 'Identitas' },
  { id: 'pengukuran', number: 2, label: 'Pengukuran' },
  { id: 'risiko', number: 3, label: 'Risiko Gula' },
  { id: 'telinga-mata', number: 4, label: 'Telinga & Mata' },
  { id: 'gigi', number: 5, label: 'Gigi' },
  { id: 'tb', number: 6, label: 'TB Anak' },
  { id: 'review', number: 7, label: 'Review' },
] as const

// ==================== Import massal CKG & POSYANDU (anak) ====================
// Struktur import mencakup SEMUA seksi pada form kunjungan anak (1–7):
// identitas anak & orang tua, pengukuran pertumbuhan, faktor risiko & penyakit,
// skrining telinga dan mata, skrining gigi, serta skrining TB anak.
// Satu sumber untuk header, sheet Panduan, dan validasi parser (pola sama
// dengan import massal CKG & POSBINDU dewasa).
type CkgAnakImportKind = 'date' | 'text' | 'enum' | 'number' | 'integer'

type CkgAnakImportField = {
  header: string
  wajib: 'Wajib' | 'Opsional' | '-'
  cara: string
  kind: CkgAnakImportKind
  options?: readonly string[]
  min?: number
  max?: number
}

const CKG_ANAK_ADA_OPTIONS = ['Tidak Ada', 'Ada'] as const

const CKG_ANAK_IMPORT_FIELDS: CkgAnakImportField[] = [
  // ---------- 1. Identitas Anak & Lokasi ----------
  { header: 'Tanggal Ukur', wajib: 'Wajib', cara: 'Format YYYY-MM-DD, mis. 2026-12-23', kind: 'date' },
  { header: 'Status', wajib: 'Opsional', cara: 'final / draft; kosong = final', kind: 'enum', options: ['final', 'draft'] },
  { header: 'Sasaran', wajib: 'Opsional', cara: 'Baru / Lama', kind: 'enum', options: ['Baru', 'Lama'] },
  { header: 'Kelurahan', wajib: 'Wajib', cara: 'Nama persis seperti menu Wilayah, mis. PADASUKA — harus termasuk wilayah posyandu (Padasuka/Setiamanah)', kind: 'text' },
  { header: 'RW', wajib: 'Opsional', cara: 'Nomor RW pada kelurahan tsb; kosongkan bila tidak diketahui. Format sel Teks (nol depan "01" tetap diterima)', kind: 'text' },
  { header: 'RT', wajib: 'Opsional', cara: 'Nomor RT pada RW tsb; kosongkan bila tidak diketahui', kind: 'text' },
  { header: 'Nama Posyandu', wajib: 'Wajib', cara: 'Harus ada di tab Master Posyandu dan sesuai wilayah kelurahan', kind: 'text' },
  { header: 'Nama Anak', wajib: 'Wajib', cara: 'Sesuai akta/KK', kind: 'text' },
  { header: 'NIK Anak', wajib: 'Wajib', cara: '16 digit angka (format sel Teks). NIK baru membuat data anak baru; NIK lama memakai data anak tersebut', kind: 'text' },
  { header: 'Tanggal Lahir', wajib: 'Opsional', cara: 'Format YYYY-MM-DD; tidak boleh melebihi tanggal ukur. Umur (Tahun/Bulan/Hari) dihitung & disimpan otomatis', kind: 'date' },
  { header: 'Jenis Kelamin', wajib: 'Opsional', cara: 'Laki-laki / Perempuan', kind: 'enum', options: CKG_GENDER_OPTIONS },
  { header: 'Anak-ke', wajib: 'Opsional', cara: 'Bilangan bulat ≥ 1', kind: 'integer', min: 1 },
  { header: 'Usia Hamil (minggu)', wajib: 'Opsional', cara: 'Angka ≥ 0; usia kehamilan ibu saat melahirkan', kind: 'number', min: 0 },
  { header: 'Berat Lahir (kg)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  { header: 'Panjang Lahir (cm)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  { header: 'Lingkar Kepala Lahir (cm)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  { header: 'Punya KIA', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'KIA Bayi Kecil', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'IMD', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'Nama Orang Tua', wajib: 'Opsional', cara: 'Nama ibu/ayah', kind: 'text' },
  { header: 'NIK Orang Tua', wajib: 'Opsional', cara: '16 digit angka (boleh kosong). Bila sama dengan ortu terdaftar, data ortu lama dipakai ulang', kind: 'text' },
  { header: 'No. KK', wajib: 'Opsional', cara: 'Maksimal 16 digit (format sel Teks)', kind: 'text' },
  { header: 'HP Orang Tua', wajib: 'Opsional', cara: 'Format sel Teks agar nol depan tidak hilang, mis. 081234567890', kind: 'text' },
  { header: 'Alamat', wajib: 'Opsional', cara: 'Alamat rumah anak', kind: 'text' },
  // ---------- 2. Pengukuran Pertumbuhan ----------
  { header: 'TB / PB (cm)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  { header: 'Cara Ukur', wajib: 'Opsional', cara: '1 / 2 (sesuai pilihan form)', kind: 'enum', options: ['1', '2'] },
  { header: 'BB (kg)', wajib: 'Opsional', cara: 'Angka ≥ 0; desimal boleh koma (mis. 10,5)', kind: 'number', min: 0 },
  { header: 'Vitamin A', wajib: 'Opsional', cara: 'Merah / Biru', kind: 'enum', options: ['Merah', 'Biru'] },
  { header: 'ASI Bulan 1', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'ASI Bulan 2', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'ASI Bulan 3', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'ASI Bulan 4', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'ASI Bulan 5', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'ASI Bulan 6', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'LILA (cm)', wajib: 'Opsional', cara: 'Lingkar Lengan Atas; angka ≥ 0', kind: 'number', min: 0 },
  { header: 'Lingkar Kepala (cm)', wajib: 'Opsional', cara: 'Angka ≥ 0', kind: 'number', min: 0 },
  { header: 'Kelas Ibu Balita', wajib: 'Opsional', cara: '1 = Ya, 2 = Tidak', kind: 'enum', options: CKG_NUM_YES_NO },
  { header: 'Punya BPJS', wajib: 'Opsional', cara: '1 = Ya, 2 = Tidak', kind: 'enum', options: CKG_NUM_YES_NO },
  { header: 'Air Bersih', wajib: 'Opsional', cara: '1 = Ya, 2 = Tidak', kind: 'enum', options: CKG_NUM_YES_NO },
  { header: 'Jamban Sehat', wajib: 'Opsional', cara: '1 = Ya, 2 = Tidak', kind: 'enum', options: CKG_NUM_YES_NO },
  { header: 'Imunisasi', wajib: 'Opsional', cara: '1 = Ya, 2 = Tidak', kind: 'enum', options: CKG_NUM_YES_NO },
  { header: 'Ada yang Merokok', wajib: 'Opsional', cara: '1 = Ya, 2 = Tidak', kind: 'enum', options: CKG_NUM_YES_NO },
  { header: 'Riwayat Kecacingan', wajib: 'Opsional', cara: '1 = Ya, 2 = Tidak', kind: 'enum', options: CKG_NUM_YES_NO },
  { header: 'Riwayat Ibu KEK', wajib: 'Opsional', cara: '1 = Ya, 2 = Tidak', kind: 'enum', options: CKG_NUM_YES_NO },
  { header: 'Penyakit Penyerta', wajib: 'Opsional', cara: '1 = Ya, 2 = Tidak', kind: 'enum', options: CKG_NUM_YES_NO },
  // ---------- 3. Faktor Risiko Gula & Penyakit ----------
  { header: 'Riwayat Gula Darah', wajib: 'Opsional', cara: 'Ya / Tidak', kind: 'enum', options: CKG_YES_NO },
  { header: 'Demografi Anak', wajib: 'Opsional', cara: 'Disabilitas / Non Disabilitas', kind: 'enum', options: ['Disabilitas', 'Non Disabilitas'] },
  { header: 'Penyakit Kusta', wajib: 'Opsional', cara: 'Tidak Ada / Kusta / Bukan Kusta / Meragukan', kind: 'enum', options: ['Tidak Ada', 'Kusta', 'Bukan Kusta', 'Meragukan'] },
  { header: 'Frambusia / Papiloma (Kutil)', wajib: 'Opsional', cara: 'Tidak Ada / Frambusia / Suspek Frambusia', kind: 'enum', options: ['Tidak Ada', 'Frambusia', 'Suspek Frambusia'] },
  { header: 'Scabies', wajib: 'Opsional', cara: 'Tidak Ada / Bukan Scabies / Meragukan / Scabies', kind: 'enum', options: ['Tidak Ada', 'Bukan Scabies', 'Meragukan', 'Scabies'] },
  // ---------- 4. Skrining Telinga dan Mata ----------
  { header: 'Daya Dengar', wajib: 'Opsional', cara: 'Sesuai Umur / Ada Kemungkinan Penyimpangan', kind: 'enum', options: ['Sesuai Umur', 'Ada Kemungkinan Penyimpangan'] },
  { header: 'Daya Lihat', wajib: 'Opsional', cara: 'Baik / Kurang', kind: 'enum', options: ['Baik', 'Kurang'] },
  { header: 'Serumen Impaksi', wajib: 'Opsional', cara: 'Tidak Ada / Ada', kind: 'enum', options: CKG_ANAK_ADA_OPTIONS },
  { header: 'Infeksi Telinga', wajib: 'Opsional', cara: 'Tidak Ada / Ada', kind: 'enum', options: CKG_ANAK_ADA_OPTIONS },
  { header: 'Kondisi Mata', wajib: 'Opsional', cara: 'Normal / Curiga Kelainan Mata', kind: 'enum', options: ['Normal', 'Curiga Kelainan Mata'] },
  // ---------- 5. Skrining Gigi ----------
  { header: 'Jumlah Gigi Karies', wajib: 'Opsional', cara: 'Bilangan bulat ≥ 0', kind: 'integer', min: 0 },
  // ---------- 6. Skrining TB Anak ----------
  { header: 'Pernah / Sedang Batuk', wajib: 'Opsional', cara: 'Tidak Batuk / Ya - > 2 Minggu / Ya - < 2 Minggu', kind: 'enum', options: ['Tidak Batuk', 'Ya - > 2 Minggu', 'Ya - < 2 Minggu'] },
  { header: 'BB Turun / Tidak Naik 2 Bulan Terakhir', wajib: 'Opsional', cara: 'Tidak Ada / Ada', kind: 'enum', options: CKG_ANAK_ADA_OPTIONS },
  { header: 'Sering Demam Lebih dari 2 Minggu', wajib: 'Opsional', cara: 'Tidak Ada / Ada', kind: 'enum', options: CKG_ANAK_ADA_OPTIONS },
  { header: 'Lesu, Anak Kurang Aktif Bermain', wajib: 'Opsional', cara: 'Tidak Ada / Ada', kind: 'enum', options: CKG_ANAK_ADA_OPTIONS },
  { header: 'Pembesaran Kelenjar Getah Bening', wajib: 'Opsional', cara: 'Tidak Ada / Ada', kind: 'enum', options: CKG_ANAK_ADA_OPTIONS },
  { header: 'Dilakukan Pemeriksaan Radiologi Toraks', wajib: 'Opsional', cara: 'Tidak Ada / Ada', kind: 'enum', options: CKG_ANAK_ADA_OPTIONS },
]

const CKG_ANAK_IMPORT_HEADERS = CKG_ANAK_IMPORT_FIELDS.map((f) => f.header)
// Hanya kolom bertanda "Wajib" yang harus ada di file import; kolom opsional
// boleh dihapus / tidak disertakan dan nilainya dianggap kosong.
const CKG_ANAK_REQUIRED_IMPORT_HEADERS = CKG_ANAK_IMPORT_FIELDS
  .filter((f) => f.wajib === 'Wajib')
  .map((f) => f.header)
const CKG_ANAK_IMPORT_FIELD_BY_HEADER = new Map<string, CkgAnakImportField>(
  CKG_ANAK_IMPORT_FIELDS.map((f) => [f.header, f] as const),
)

type CkgAnakImportRow = {
  rowNum: number
  nik: string
  fullName: string
  form: CkgAnakForm
}

function downloadCkgAnakImportTemplate() {
  const header = [...CKG_ANAK_IMPORT_HEADERS]
  const exampleFrom = (values: Record<string, string | number>): (string | number)[] =>
    header.map((h) => (values[h] ?? ''))
  const exampleA = exampleFrom({
    'Tanggal Ukur': '2026-12-23', 'Status': 'final', 'Sasaran': 'Baru', 'Kelurahan': 'PADASUKA', 'RW': '21', 'RT': '5',
    'Nama Posyandu': 'Melati 21B', 'Nama Anak': 'Contoh Anak Satu', 'NIK Anak': '3273010101010001',
    'Tanggal Lahir': '2023-05-12', 'Jenis Kelamin': 'Laki-laki', 'Anak-ke': 1, 'Usia Hamil (minggu)': 38,
    'Berat Lahir (kg)': 3.1, 'Panjang Lahir (cm)': 49, 'Lingkar Kepala Lahir (cm)': 33,
    'Punya KIA': 'Ya', 'KIA Bayi Kecil': 'Tidak', 'IMD': 'Ya',
    'Nama Orang Tua': 'Contoh Ibu Satu', 'NIK Orang Tua': '3273010101010002', 'No. KK': '3273010101010003',
    'HP Orang Tua': '081234567890', 'Alamat': 'Jl. Contoh No. 1',
    'TB / PB (cm)': 82, 'Cara Ukur': '1', 'BB (kg)': 10.5, 'Vitamin A': 'Merah',
    'ASI Bulan 1': 'Ya', 'ASI Bulan 2': 'Ya', 'ASI Bulan 3': 'Ya', 'ASI Bulan 4': 'Ya', 'ASI Bulan 5': 'Ya', 'ASI Bulan 6': 'Ya',
    'LILA (cm)': 15, 'Lingkar Kepala (cm)': 47, 'Kelas Ibu Balita': '1', 'Punya BPJS': '1',
    'Air Bersih': '1', 'Jamban Sehat': '1', 'Imunisasi': '1', 'Ada yang Merokok': '2',
    'Riwayat Kecacingan': '2', 'Riwayat Ibu KEK': '2', 'Penyakit Penyerta': '2',
    'Riwayat Gula Darah': 'Tidak', 'Demografi Anak': 'Non Disabilitas', 'Penyakit Kusta': 'Tidak Ada',
    'Frambusia / Papiloma (Kutil)': 'Tidak Ada', 'Scabies': 'Tidak Ada',
    'Daya Dengar': 'Sesuai Umur', 'Daya Lihat': 'Baik', 'Serumen Impaksi': 'Tidak Ada',
    'Infeksi Telinga': 'Tidak Ada', 'Kondisi Mata': 'Normal', 'Jumlah Gigi Karies': 0,
    'Pernah / Sedang Batuk': 'Tidak Batuk', 'BB Turun / Tidak Naik 2 Bulan Terakhir': 'Tidak Ada',
    'Sering Demam Lebih dari 2 Minggu': 'Tidak Ada', 'Lesu, Anak Kurang Aktif Bermain': 'Tidak Ada',
    'Pembesaran Kelenjar Getah Bening': 'Tidak Ada', 'Dilakukan Pemeriksaan Radiologi Toraks': 'Tidak Ada',
  })
  const exampleB = exampleFrom({
    'Tanggal Ukur': '2026-12-23', 'Status': 'final', 'Sasaran': 'Lama', 'Kelurahan': 'SETIAMANAH',
    'Nama Posyandu': '(2) Sedap Malam', 'Nama Anak': 'Contoh Anak Dua', 'NIK Anak': '3273010101020002',
    'Tanggal Lahir': '2022-02-08', 'Jenis Kelamin': 'Perempuan', 'Anak-ke': 2,
    'Nama Orang Tua': 'Contoh Ayah Dua', 'NIK Orang Tua': '3273010101020003', 'No. KK': '3273010101020004',
    'HP Orang Tua': '081298765432', 'Alamat': 'Jl. Contoh No. 2',
    'TB / PB (cm)': 95, 'Cara Ukur': '1', 'BB (kg)': 13.2, 'Vitamin A': 'Biru',
    'LILA (cm)': 16, 'Lingkar Kepala (cm)': 48, 'Kelas Ibu Balita': '1', 'Punya BPJS': '2',
    'Air Bersih': '1', 'Jamban Sehat': '1', 'Imunisasi': '1', 'Ada yang Merokok': '1',
    'Riwayat Kecacingan': '2', 'Riwayat Ibu KEK': '2', 'Penyakit Penyerta': '2',
    'Riwayat Gula Darah': 'Tidak', 'Demografi Anak': 'Non Disabilitas', 'Penyakit Kusta': 'Tidak Ada',
    'Frambusia / Papiloma (Kutil)': 'Tidak Ada', 'Scabies': 'Tidak Ada',
    'Daya Dengar': 'Sesuai Umur', 'Daya Lihat': 'Baik', 'Serumen Impaksi': 'Ada',
    'Infeksi Telinga': 'Tidak Ada', 'Kondisi Mata': 'Normal', 'Jumlah Gigi Karies': 2,
    'Pernah / Sedang Batuk': 'Ya - < 2 Minggu', 'BB Turun / Tidak Naik 2 Bulan Terakhir': 'Tidak Ada',
    'Sering Demam Lebih dari 2 Minggu': 'Tidak Ada', 'Lesu, Anak Kurang Aktif Bermain': 'Tidak Ada',
    'Pembesaran Kelenjar Getah Bening': 'Tidak Ada', 'Dilakukan Pemeriksaan Radiologi Toraks': 'Tidak Ada',
  })
  const dataWs = XLSX.utils.aoa_to_sheet([header])
  dataWs['!cols'] = header.map(() => ({ wch: 24 }))
  const exampleWs = XLSX.utils.aoa_to_sheet([header, exampleA, exampleB])
  exampleWs['!cols'] = dataWs['!cols']
  const panduanRows: string[][] = CKG_ANAK_IMPORT_FIELDS.map((f) => [f.header, f.wajib, f.cara])
  panduanRows.push(['Umur', '-', 'Tidak ada kolomnya: dihitung otomatis dari Tanggal Lahir s.d. Tanggal Ukur (Tahun/Bulan/Hari).'])
  panduanRows.push(['Kosong = belum diisi', '-', 'Kolom opsional yang dikosongkan TIDAK dianggap "Tidak" — hanya pilihan Ya/Tidak yang diketik yang tersimpan.'])
  panduanRows.push(['Kolom opsional', '-', 'Header bertanda "Opsional" boleh dihapus / tidak disertakan — nilainya dianggap kosong. Hanya header bertanda "Wajib" yang harus ada di file.'])
  const panduanWs = XLSX.utils.aoa_to_sheet([['Kolom', 'Wajib?', 'Cara Isi'], ...panduanRows])
  panduanWs['!cols'] = [{ wch: 40 }, { wch: 12 }, { wch: 100 }]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, dataWs, 'Data')
  XLSX.utils.book_append_sheet(wb, exampleWs, 'Contoh')
  XLSX.utils.book_append_sheet(wb, panduanWs, 'Panduan')
  XLSX.writeFile(wb, 'template_import_ckg_posyandu_anak.xlsx')
}

type CkgAnakTab = 'dashboard' | 'daftar' | 'anak' | 'master' | 'monitoring' | 'laporan'

function CkgPosyanduAnakPage({ profile, kelurahan, rw, rt }: { profile: UserProfile | null; kelurahan: Region[]; rw: Region[]; rt: Region[] }) {
  const [tab, setTab] = useState<CkgAnakTab>('dashboard')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [children_, setChildren] = useState<Record<string, any>[]>([])
  const [parents, setParents] = useState<Record<string, any>[]>([])
  const [visits, setVisits] = useState<Record<string, any>[]>([])
  const [posyanduList, setPosyanduList] = useState<Record<string, any>[]>([])
  const [kaderList, setKaderList] = useState<Record<string, any>[]>([])

  const [formOpen, setFormOpen] = useState(false)
  const [editingVisitId, setEditingVisitId] = useState<string | null>(null)
  const [formData, setFormData] = useState<CkgAnakForm>(() => emptyCkgAnakForm())
  const [submitting, setSubmitting] = useState(false)
  const [nikInfo, setNikInfo] = useState('')
  const [existingChild, setExistingChild] = useState<Record<string, any> | null>(null)
  const [childQuery, setChildQuery] = useState('')
  const [childResults, setChildResults] = useState<Record<string, any>[]>([])
  const [activeFormSection, setActiveFormSection] = useState<string>(CKG_ANAK_FORM_SECTIONS[0].id)

  const [anakQuery, setAnakQuery] = useState('')
  const [detailChild, setDetailChild] = useState<Record<string, any> | null>(null)
  const [detailAudits, setDetailAudits] = useState<Record<string, any>[]>([])

  // Filter dashboard
  const [dashStart, setDashStart] = useState(defaultFilterStart())
  const [dashEnd, setDashEnd] = useState(defaultFilterEnd())
  const [dashKelurahanId, setDashKelurahanId] = useState('')
  const [dashRwId, setDashRwId] = useState('')
  const [dashRtId, setDashRtId] = useState('')
  const [dashPosyanduId, setDashPosyanduId] = useState('')
  const [dashKaderId, setDashKaderId] = useState('')

  // Daftar Kunjungan mengikuti pola CKG & POSBINDU: filter tanggal + wilayah,
  // pencarian bebas (mengabaikan tanggal), pagination, multi-select, detail baris.
  const [filterKelurahanId, setFilterKelurahanId] = useState('')
  const [filterRwId, setFilterRwId] = useState('')
  const [filterRtId, setFilterRtId] = useState('')
  const [filterPosyandu, setFilterPosyandu] = useState('')
  const [filterStart, setFilterStart] = useState(defaultFilterStart())
  const [filterEnd, setFilterEnd] = useState(defaultFilterEnd())
  const [searchQuery, setSearchQuery] = useState('')
  const [tablePage, setTablePage] = useState(1)
  const [selectedVisitIds, setSelectedVisitIds] = useState<string[]>([])
  const [bulkDeleting, setBulkDeleting] = useState(false)
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false)
  const [bulkConfirmText, setBulkConfirmText] = useState('')
  const [notice, setNotice] = useState<{ kind: 'info' | 'warn'; text: string } | null>(null)
  const [viewVisit, setViewVisit] = useState<Record<string, any> | null>(null)
  const [duplicateSourceLabel, setDuplicateSourceLabel] = useState('')
  const [focusExamDate, setFocusExamDate] = useState(false)
  const examDateRef = useRef<HTMLInputElement>(null)

  // Master Posyandu (master existing yang sama dengan modul CKG & POSBINDU)
  const [masterFormOpen, setMasterFormOpen] = useState(false)
  const [masterEditing, setMasterEditing] = useState<Record<string, any> | null>(null)
  const [masterName, setMasterName] = useState('')
  const [masterWilayah, setMasterWilayah] = useState('')
  const [masterKaderId, setMasterKaderId] = useState('')
  const [masterSearch, setMasterSearch] = useState('')
  const [masterWilayahFilter, setMasterWilayahFilter] = useState('')
  const masterFormRef = useRef<HTMLFormElement>(null)

  // Import massal (template Excel)
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [importWarnings, setImportWarnings] = useState<string[]>([])
  const [pendingImport, setPendingImport] = useState<CkgAnakImportRow[] | null>(null)
  const [importing, setImporting] = useState(false)
  const [importProgress, setImportProgress] = useState('')
  const ckgAnakImportRef = useRef<HTMLInputElement>(null)

  // Master Posyandu mengikuti aturan modul CKG & POSBINDU: akses terpisah
  // `posyandu_master` di modul Pengguna; kader tidak pernah mendapat akses ini.
  const canManageMaster = canAccessModule(profile, 'ckg_posyandu') && canAccessModule(profile, 'posyandu_master')
  const showMasterTab = canManageMaster

  const isKader = profile?.role === 'kader'
  const kaderKelurahan = isKader && profile?.kelurahanId ? kelurahan.filter((k) => k.id === profile.kelurahanId) : kelurahan
  const kaderRw = !isKader
    ? rw
    : profile?.rwId
      ? rw.filter((r) => r.id === profile.rwId)
      : profile?.kelurahanId
        ? rw.filter((r) => r.kelurahanId === profile.kelurahanId)
        : rw
  const kaderRtIdSet = isKader ? new Set<string>(profile?.rtIds?.length ? profile.rtIds : profile?.rtId ? [profile.rtId] : []) : null
  const kaderRt = !isKader
    ? rt
    : kaderRtIdSet && kaderRtIdSet.size > 0
      ? rt.filter((r) => kaderRtIdSet.has(r.id))
      : profile?.rwId
        ? rt.filter((r) => r.rwId === profile.rwId)
        : rt
  const kaderDefaultRtId = profile?.rtIds?.[0] || profile?.rtId || ''

  // Posyandu yang boleh dipilih kader: yang dipetakan ke dirinya, atau belum terpetakan.
  const kaderPosyanduVisible = (item: Record<string, any>) => {
    if (!isKader) return true
    return !item.kader_id || item.kader_id === profile?.id
  }

  const childrenById = useMemo(() => new Map(children_.map((c) => [c.id, c])), [children_])
  const parentsById = useMemo(() => new Map(parents.map((p) => [p.id, p])), [parents])
  const posyanduById = useMemo(() => new Map(posyanduList.map((p) => [p.id, p])), [posyanduList])

  const set = (key: string, value: unknown) => setFormData((prev) => ({ ...prev, [key]: value }))

  const wilayahFromKelurahan = (kelId: string): string => {
    const name = kelurahan.find((item) => item.id === kelId)?.name ?? ''
    return POSYANDU_WILAYAH.find((w) => w.toLowerCase() === name.toLowerCase()) ?? ''
  }
  const kelName = (id: string) => kelurahan.find((item) => item.id === id)?.name || '-'
  const posyanduName = (id: string) => posyanduList.find((item) => item.id === id)?.name || '-'
  const kaderName = (id: string) => kaderList.find((k) => k.id === id)?.full_name || '-'
  void kelName

  async function loadAll() {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    try {
      const [childRows, parentRows, visitRows, posRows, kaderRows] = await Promise.all([
        fetchAllRows<Record<string, any>>('ckg_children', '*', undefined, { column: 'full_name', ascending: true }),
        fetchAllRows<Record<string, any>>('ckg_parents', '*', undefined, { column: 'full_name', ascending: true }),
        fetchAllRows<Record<string, any>>('ckg_visits', '*', undefined, { column: 'exam_date', ascending: false }),
        fetchAllRows<Record<string, any>>('posyandu', '*', undefined, { column: 'name', ascending: true }),
        fetchAllRows<Record<string, any>>('profiles', 'id, full_name, username, role', (q) => q.eq('role', 'kader'), { column: 'full_name', ascending: true })
          .catch(() => [] as Record<string, any>[]),
      ])
      setChildren(childRows)
      setParents(parentRows)
      setVisits(visitRows)
      setPosyanduList(sortPosyanduNatural(posRows))
      const kaderRowsWithSelf = isKader && profile && !kaderRows.some((k) => k.id === profile.id)
        ? [{ id: profile.id, full_name: profile.fullName, username: profile.username, role: 'kader' }, ...kaderRows]
        : kaderRows
      setKaderList(kaderRowsWithSelf)
    } catch (err) {
      console.error('Gagal memuat data CKG & POSYANDU (anak):', err)
      setError(`Gagal memuat data: ${err instanceof Error ? err.message : 'koneksi bermasalah'}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadAll() }, [])

  // Kader: kunci filter & form ke wilayah posyandu sendiri (mengikuti skema Entry Data).
  useEffect(() => {
    if (!isKader) return
    if (profile?.kelurahanId) {
      setFilterKelurahanId((prev) => prev || profile.kelurahanId || '')
      setDashKelurahanId((prev) => prev || profile.kelurahanId || '')
      setFormData((prev) => (prev.kelurahan_id ? prev : {
        ...prev,
        kelurahan_id: profile.kelurahanId || '',
        wilayah: wilayahFromKelurahan(profile.kelurahanId || '') || prev.wilayah,
        rw_id: prev.rw_id || profile.rwId || '',
        rt_id: prev.rt_id || kaderDefaultRtId,
      }))
    }
    if (profile?.rwId) {
      setFilterRwId((prev) => prev || profile.rwId || '')
      setDashRwId((prev) => prev || profile.rwId || '')
    }
  }, [isKader, profile?.kelurahanId, profile?.rwId, kaderDefaultRtId])

  // Filter daftar berubah → kembali ke halaman pertama & bersihkan pilihan.
  useEffect(() => {
    setTablePage(1)
    setSelectedVisitIds([])
    setBulkConfirmOpen(false)
    setBulkConfirmText('')
    setNotice(null)
    setViewVisit(null)
  }, [searchQuery, filterStart, filterEnd, filterKelurahanId, filterRwId, filterRtId, filterPosyandu])

  // Mode Duplicate: fokuskan Tanggal Ukur setelah form terbuka.
  useEffect(() => {
    if (!formOpen || !focusExamDate) return
    const timer = window.setTimeout(() => {
      examDateRef.current?.focus()
      examDateRef.current?.scrollIntoView({ block: 'center' })
    }, 80)
    return () => window.clearTimeout(timer)
  }, [formOpen, focusExamDate])

  // Bersihkan penanda Duplicate saat form ditutup/dibuka normal.
  useEffect(() => {
    if (formOpen) return
    setFocusExamDate(false)
    setDuplicateSourceLabel('')
  }, [formOpen])

  async function logAudit(entityType: string, entityId: string, action: string, changes: Record<string, unknown>) {
    if (!supabase || !profile) return
    try {
      await supabase.from('ckg_audit_log').insert({
        entity_type: entityType,
        entity_id: entityId,
        action,
        actor_id: profile.id,
        changes,
      })
    } catch (err) {
      console.warn('Audit log gagal dicatat:', err)
    }
  }

  // ---------- Pencarian anak (Sasaran Lama & cek duplikat Sasaran Baru) ----------
  useEffect(() => {
    const keyword = childQuery.trim()
    if (keyword.length < 2) { setChildResults([]); return }
    let cancelled = false
    const timer = window.setTimeout(() => {
      void (async () => {
        if (!supabase) return
        try {
          // Query terpisah per kolom (menghindari masalah spasi/karakter khusus
          // pada format .or() mentah — pola sama dengan pencarian peserta dewasa
          // hanya untuk kata kunci tunggal).
          const [byNik, byName, byParentNik, byParentKk, byParentName] = await Promise.all([
            supabase.from('ckg_children').select('*').eq('nik', keyword).limit(8),
            supabase.from('ckg_children').select('*').ilike('full_name', `%${keyword}%`).order('full_name').limit(8),
            supabase.from('ckg_parents').select('*').eq('nik', keyword).limit(8),
            supabase.from('ckg_parents').select('*').eq('kk_number', keyword).limit(8),
            supabase.from('ckg_parents').select('*').ilike('full_name', `%${keyword}%`).order('full_name').limit(8),
          ])
          const firstError = byNik.error || byName.error || byParentNik.error || byParentKk.error || byParentName.error
          if (firstError) throw firstError
          const merged = new Map<string, Record<string, any>>()
          ;(byNik.data ?? []).forEach((c: any) => merged.set(c.id, c))
          ;(byName.data ?? []).forEach((c: any) => merged.set(c.id, c))
          const parentRows = [...(byParentNik.data ?? []), ...(byParentKk.data ?? []), ...(byParentName.data ?? [])] as any[]
          const parentIds = [...new Set(parentRows.map((p) => p.id))]
          if (parentIds.length > 0 && !cancelled) {
            const { data: byParents } = await supabase.from('ckg_children').select('*').in('parent_id', parentIds).limit(8)
            ;(byParents ?? []).forEach((c: any) => merged.set(c.id, c))
          }
          if (!cancelled) setChildResults([...merged.values()].slice(0, 8))
        } catch (err) {
          console.error('Pencarian anak gagal:', err)
          if (!cancelled) setChildResults([])
        }
      })()
    }, 400)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [childQuery])

  function useExistingChild(item: Record<string, any>) {
    const parent = item.parent_id ? parentsById.get(item.parent_id) : undefined
    // Lokasi kunjungan terakhir dipakai sebagai nilai awal (tetap dapat diubah).
    const latest = visits
      .filter((v) => v.child_id === item.id)
      .sort((a, b) => String(b.exam_date ?? '').localeCompare(String(a.exam_date ?? '')))[0]
    setFormData((prev) => ({
      ...prev,
      child_id: item.id,
      parent_id: item.parent_id ?? '',
      kelurahan_id: latest?.kelurahan_id ?? prev.kelurahan_id,
      wilayah: latest?.wilayah ?? prev.wilayah,
      rw_id: latest?.rw_id ?? prev.rw_id,
      rt_id: latest?.rt_id ?? prev.rt_id,
      posyandu_id: latest?.posyandu_id ?? prev.posyandu_id,
      nik: item.nik ?? '',
      full_name: item.full_name ?? '',
      birth_date: item.birth_date ?? '',
      gender: item.gender ?? prev.gender,
      child_order: item.child_order ?? '',
      pregnancy_age: item.pregnancy_age ?? '',
      birth_weight_kg: item.birth_weight_kg ?? '',
      birth_length_cm: item.birth_length_cm ?? '',
      birth_head_circ_cm: item.birth_head_circ_cm ?? '',
      kia: item.kia ?? prev.kia,
      kia_small_baby: item.kia_small_baby ?? prev.kia_small_baby,
      imd: item.imd ?? prev.imd,
      kk_number: parent?.kk_number ?? prev.kk_number,
      parent_nik: parent?.nik ?? prev.parent_nik,
      parent_name: parent?.full_name ?? prev.parent_name,
      parent_phone: parent?.phone ?? prev.parent_phone,
      address: parent?.address ?? prev.address,
    }))
    setNikInfo(`Memakai data anak terdaftar: ${item.full_name} (${item.nik}).`)
    setExistingChild(null)
    setChildQuery('')
    setChildResults([])
  }

  async function checkChildNik(nik: string) {
    setNikInfo('')
    setExistingChild(null)
    if (!/^\d{16}$/.test(nik) || !supabase) return
    try {
      const { data, error: nikError } = await supabase
        .from('ckg_children').select('*').eq('nik', nik).limit(1)
      if (nikError) throw nikError
      const found = (data as Record<string, any>[] | undefined)?.[0]
      if (!found || found.id === formData.child_id) return
      setExistingChild(found)
      setNikInfo(`NIK sudah terdaftar atas nama ${found.full_name} — jangan buat data baru.`)
    } catch (err) {
      console.error('Cek NIK anak gagal:', err)
    }
  }

  // ---------- Form kunjungan anak ----------
  function blankChildForm(): CkgAnakForm {
    const base = emptyCkgAnakForm()
    if (isKader && profile?.kelurahanId) {
      base.kelurahan_id = profile.kelurahanId
      base.wilayah = wilayahFromKelurahan(profile.kelurahanId)
      base.rw_id = profile.rwId ?? ''
      base.rt_id = kaderDefaultRtId
      const own = posyanduList.filter((p) => p.kader_id === profile.id && (!base.wilayah || p.wilayah === base.wilayah))
      if (own.length === 1) base.posyandu_id = own[0].id
    }
    return base
  }

  function openChildForm() {
    setEditingVisitId(null)
    setError('')
    setNikInfo('')
    setExistingChild(null)
    setChildQuery('')
    setChildResults([])
    setDuplicateSourceLabel('')
    setFocusExamDate(false)
    setFormData(blankChildForm())
    setActiveFormSection('identitas')
    setFormOpen(true)
  }

  function openEditVisit(visit: Record<string, any>) {
    const child = childrenById.get(visit.child_id)
    const parent = child?.parent_id ? parentsById.get(child.parent_id) : undefined
    setEditingVisitId(visit.id)
    setError('')
    setNikInfo(child ? `Mengubah kunjungan ${child.full_name} (${visit.exam_date}).` : '')
    setExistingChild(null)
    setChildQuery('')
    setChildResults([])
    setDuplicateSourceLabel('')
    setFocusExamDate(false)
    setFormData({
      ...emptyCkgAnakForm(),
      ...normalizeCkgNumAnswers(visit),
      child_id: visit.child_id,
      parent_id: child?.parent_id ?? '',
      nik: child?.nik ?? '',
      full_name: child?.full_name ?? '',
      birth_date: child?.birth_date ?? '',
      gender: child?.gender ?? '',
      child_order: child?.child_order ?? '',
      pregnancy_age: child?.pregnancy_age ?? '',
      birth_weight_kg: child?.birth_weight_kg ?? '',
      birth_length_cm: child?.birth_length_cm ?? '',
      birth_head_circ_cm: child?.birth_head_circ_cm ?? '',
      kia: child?.kia ?? '',
      kia_small_baby: child?.kia_small_baby ?? '',
      imd: child?.imd ?? '',
      kk_number: parent?.kk_number ?? '',
      parent_nik: parent?.nik ?? '',
      parent_name: parent?.full_name ?? '',
      parent_phone: parent?.phone ?? '',
      address: parent?.address ?? '',
    })
    setActiveFormSection('identitas')
    setFormOpen(true)
  }

  function scrollToChildSection(sectionId: string) {
    const target = document.getElementById(`ckg-form-${sectionId}`)
    if (!target) return
    setActiveFormSection(sectionId)
    target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.setTimeout(() => {
      target.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
    }, 450)
  }

  const childFormSectionForError = (message: string): string => {
    const text = message.toLowerCase()
    if (/tubuh|pengukuran|tb\/pb|vitamin|asi|lila|lingkar kepala|imunisasi/.test(text)) return 'pengukuran'
    if (/gula|kusta|frambusia|scabies|disabilitas/.test(text)) return 'risiko'
    if (/telinga|mata|serumen|daya dengar|daya lihat/.test(text)) return 'telinga-mata'
    if (/gigi|karies/.test(text)) return 'gigi'
    if (/batuk|tb |toraks|demam|lesu|kelenjar/.test(text)) return 'tb'
    return 'identitas'
  }

  function validateChildForm(isFinal: boolean): string {
    const examDate = String(formData.exam_date ?? '').trim()
    if (!examDate) return 'Tanggal ukur wajib diisi.'
    const fullName = String(formData.full_name ?? '').trim()
    if (!fullName) return 'Nama anak wajib diisi.'
    const nik = String(formData.nik ?? '').trim()
    if (!/^\d{16}$/.test(nik)) return 'NIK anak harus 16 digit angka.'
    const birthDate = String(formData.birth_date ?? '').trim()
    if (birthDate && posyanduAgeParts(birthDate, examDate) === null) {
      return 'Tanggal lahir tidak boleh melebihi tanggal ukur.'
    }
    // Angka fisik tidak boleh negatif / tidak valid.
    for (const key of CKG_NUMERIC_COLUMNS) {
      const raw = String(formData[key] ?? '').trim()
      if (!raw) continue
      const value = posyanduNumber(raw)
      if (value === null || value < 0) return `${key.replace(/_/g, ' ')} harus berupa angka 0 atau lebih.`
    }
    if (isFinal) {
      if (!String(formData.kelurahan_id ?? '').trim()) return 'Wilayah Posyandu/Kelurahan wajib dipilih.'
      if (!String(formData.wilayah ?? '').trim()) return 'Kelurahan tersebut belum terdaftar sebagai wilayah posyandu (Padasuka/Setiamanah).'
      if (!String(formData.posyandu_id ?? '').trim()) return 'Nama posyandu wajib dipilih.'
      if (!birthDate) return 'Tanggal lahir wajib diisi untuk submit final.'
      if (!String(formData.gender ?? '').trim()) return 'Jenis kelamin wajib dipilih untuk submit final.'
    }
    // Kader tidak boleh menyimpan data di luar mapping wilayahnya.
    if (isKader) {
      if (profile?.kelurahanId && formData.kelurahan_id && formData.kelurahan_id !== profile.kelurahanId) return 'Data di luar wilayah Anda.'
      if (profile?.rwId && formData.rw_id && formData.rw_id !== profile.rwId) return 'Data di luar wilayah Anda.'
      if (formData.rt_id && kaderRtIdSet && kaderRtIdSet.size > 0 && !kaderRtIdSet.has(String(formData.rt_id))) return 'RT di luar wilayah Anda.'
      const chosenPosyandu = posyanduList.find((p) => p.id === formData.posyandu_id)
      if (chosenPosyandu && !kaderPosyanduVisible(chosenPosyandu)) return 'Posyandu di luar wilayah Anda.'
    }
    return ''
  }

  async function saveChildVisit(targetStatus: 'draft' | 'final') {
    if (!supabase || !profile) return
    const problem = validateChildForm(targetStatus === 'final')
    if (problem) {
      setError(problem)
      scrollToChildSection(childFormSectionForError(problem))
      return
    }
    if (targetStatus === 'final') {
      const ok = window.confirm(editingVisitId
        ? 'Simpan hasil perubahan kunjungan ini sebagai data final?'
        : 'Simpan kunjungan ini sebagai data final?')
      if (!ok) return
    }
    setError('')
    setSubmitting(true)
    try {
      const nik = String(formData.nik ?? '').trim()
      // 1) Orang tua — pakai baris lama bila NIK ortu sudah ada.
      let parentId = String(formData.parent_id ?? '')
      const parentNik = String(formData.parent_nik ?? '').trim()
      const parentPayload: Record<string, unknown> = {
        kk_number: String(formData.kk_number ?? '').trim().slice(0, 16),
        nik: parentNik,
        full_name: String(formData.parent_name ?? '').trim(),
        phone: String(formData.parent_phone ?? '').trim(),
        address: String(formData.address ?? '').trim(),
      }
      if (parentNik) {
        const { data: foundParents } = await supabase.from('ckg_parents').select('id').eq('nik', parentNik).limit(1)
        const foundParent = (foundParents as { id: string }[] | null)?.[0]
        if (foundParent && foundParent.id !== parentId) parentId = foundParent.id
      }
      if (parentId) {
        // Hanya timpa kolom terisi agar data lama tidak terhapus oleh isian kosong.
        const patch: Record<string, unknown> = {}
        Object.entries(parentPayload).forEach(([key, value]) => {
          if (value !== '' && value !== null && value !== undefined) patch[key] = value
        })
        if (Object.keys(patch).length > 0) {
          const { error: parentUpdateError } = await supabase.from('ckg_parents').update(patch).eq('id', parentId)
          if (parentUpdateError) throw parentUpdateError
          await logAudit('parent', parentId, 'update', { nik: parentNik || undefined })
        }
      } else if (parentPayload.full_name || parentNik || parentPayload.kk_number) {
        const { data: createdParent, error: parentInsertError } = await supabase
          .from('ckg_parents')
          .insert({ ...parentPayload, created_by: profile.id })
          .select('id')
          .single()
        if (parentInsertError) throw parentInsertError
        if (!createdParent) throw new Error('Gagal menyimpan data orang tua.')
        parentId = createdParent.id
        await logAudit('parent', parentId, 'create', { nik: parentNik || undefined })
      }

      // 2) Anak — satu master per NIK; tidak membuat duplikat.
      let childId = String(formData.child_id ?? '')
      const childPayload = pickCkgFields(formData, CKG_CHILD_COLUMNS)
      childPayload.parent_id = parentId || null
      const { data: existingChildRows, error: childFindError } = await supabase
        .from('ckg_children').select('id').eq('nik', nik).limit(1)
      if (childFindError) throw childFindError
      const existingChildRow = (existingChildRows as { id: string }[] | null)?.[0]
      if (existingChildRow) {
        childId = existingChildRow.id
        const patch: Record<string, unknown> = {}
        Object.entries(childPayload).forEach(([key, value]) => {
          if (value === null || value === undefined || value === '') return
          patch[key] = value
        })
        if (Object.keys(patch).length > 0) {
          const { error: childUpdateError } = await supabase.from('ckg_children').update(patch).eq('id', childId)
          if (childUpdateError) throw childUpdateError
          await logAudit('child', childId, 'update', { nik })
        }
      } else {
        const { data: createdChild, error: childInsertError } = await supabase
          .from('ckg_children')
          .insert({ ...childPayload, created_by: profile.id })
          .select('id')
          .single()
        if (childInsertError) throw childInsertError
        if (!createdChild) throw new Error('Gagal menyimpan data anak.')
        childId = createdChild.id
        await logAudit('child', childId, 'create', { nik })
      }

      // 3) Kunjungan — record baru untuk entry baru; update baris yang sama untuk
      // edit (termasuk mengubah draft menjadi final), mencegah duplikasi.
      const examDate = String(formData.exam_date ?? '')
      const birthDate = String(formData.birth_date ?? '')
      const ageParts = birthDate ? posyanduAgeParts(birthDate, examDate) : null
      const visitPayload = pickCkgFields({
        // Jawaban Ya/Tidak pada blok Pengukuran Pertumbuhan selalu disimpan
        // sebagai angka (1 = Ya, 2 = Tidak).
        ...normalizeCkgNumAnswers(formData),
        status: targetStatus,
        age_years: ageParts?.years ?? '',
        age_months: ageParts?.months ?? '',
        age_days: ageParts?.days ?? '',
      }, CKG_VISIT_COLUMNS)
      visitPayload.child_id = childId
      if (editingVisitId) {
        // Pertahankan pemilik asli agar edit admin tidak mencuri kepemilikan.
        delete visitPayload.created_by
        const { error: visitUpdateError } = await supabase.from('ckg_visits').update(visitPayload).eq('id', editingVisitId)
        if (visitUpdateError) throw visitUpdateError
        await logAudit('visit', editingVisitId, 'update', { nik, exam_date: examDate, status: targetStatus })
      } else {
        visitPayload.created_by = profile.id
        const { data: createdVisit, error: visitInsertError } = await supabase
          .from('ckg_visits')
          .insert(visitPayload)
          .select('id')
          .single()
        if (visitInsertError) throw visitInsertError
        if (!createdVisit) throw new Error('Gagal menyimpan kunjungan.')
        await logAudit('visit', createdVisit.id, 'create', { nik, exam_date: examDate, status: targetStatus })
      }

      setFormOpen(false)
      setEditingVisitId(null)
      await loadAll()
      if (targetStatus === 'draft') window.alert('Draft tersimpan. Anda dapat melanjutkannya kapan saja lewat Riwayat Pengukuran.')
    } catch (err) {
      console.error('Simpan kunjungan anak gagal:', err)
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data anak.')
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteVisit(visit: Record<string, any>) {
    if (!supabase) return
    const child = childrenById.get(visit.child_id)
    if (!window.confirm(`Hapus kunjungan ${child?.full_name ?? 'anak ini'} tanggal ${visit.exam_date}? Riwayat audit tetap tercatat.`)) return
    const { error: deleteError } = await supabase.from('ckg_visits').delete().eq('id', visit.id)
    if (deleteError) { window.alert(`Gagal menghapus: ${deleteError.message}`); return }
    await logAudit('visit', visit.id, 'delete', { exam_date: visit.exam_date ?? '', child_id: visit.child_id ?? '' })
    setSelectedVisitIds((prev) => prev.filter((id) => id !== visit.id))
    setViewVisit((prev) => (prev?.id === visit.id ? null : prev))
    await loadAll()
  }

  // ---------- Daftar mengikuti pola CKG & POSBINDU: seleksi, duplikat, hapus massal ----------
  const canBulkDeleteVisits = profile?.role === 'super_admin'

  function duplicateSelectedVisit() {
    if (selectedVisitIds.length === 0) {
      setNotice({ kind: 'warn', text: 'Belum ada data dipilih. Centang tepat 1 baris pada tabel, lalu klik Duplicate.' })
      return
    }
    if (selectedVisitIds.length > 1) {
      setNotice({
        kind: 'warn',
        text: `Duplicate hanya dapat dilakukan untuk 1 data dalam satu proses. Saat ini terpilih ${selectedVisitIds.length} baris — lepas centang sampai tersisa 1.`,
      })
      return
    }
    const source = visits.find((item) => item.id === selectedVisitIds[0])
    if (!source) {
      setNotice({ kind: 'warn', text: 'Data terpilih tidak ditemukan di daftar. Muat ulang daftar, lalu pilih kembali.' })
      return
    }
    const child = childrenById.get(source.child_id)
    const parent = child?.parent_id ? parentsById.get(child.parent_id) : undefined
    setEditingVisitId(null)
    setError('')
    setNikInfo(child ? `Memakai data anak terdaftar: ${child.full_name} (${child.nik}).` : '')
    setExistingChild(null)
    setChildQuery('')
    setChildResults([])
    setFormData({
      ...emptyCkgAnakForm(),
      ...normalizeCkgNumAnswers(source),
      exam_date: defaultFilterEnd(),
      child_id: source.child_id,
      parent_id: child?.parent_id ?? '',
      nik: child?.nik ?? '',
      full_name: child?.full_name ?? '',
      birth_date: child?.birth_date ?? '',
      gender: child?.gender ?? '',
      child_order: child?.child_order ?? '',
      pregnancy_age: child?.pregnancy_age ?? '',
      birth_weight_kg: child?.birth_weight_kg ?? '',
      birth_length_cm: child?.birth_length_cm ?? '',
      birth_head_circ_cm: child?.birth_head_circ_cm ?? '',
      kia: child?.kia ?? '',
      kia_small_baby: child?.kia_small_baby ?? '',
      imd: child?.imd ?? '',
      kk_number: parent?.kk_number ?? '',
      parent_nik: parent?.nik ?? '',
      parent_name: parent?.full_name ?? '',
      parent_phone: parent?.phone ?? '',
      address: parent?.address ?? '',
    })
    setDuplicateSourceLabel(`${child?.full_name || 'anak ini'} · ${source.exam_date}`)
    setActiveFormSection('identitas')
    setFocusExamDate(true)
    setSelectedVisitIds([])
    setNotice(null)
    setFormOpen(true)
  }

  // Hapus massal hanya super_admin, wajib ketik "HAPUS" (pola CKG & POSBINDU/Entry Data).
  async function deleteSelectedVisits() {
    if (!canBulkDeleteVisits || selectedVisitIds.length === 0 || !supabase) return
    if (!bulkConfirmOpen || bulkConfirmText.trim().toUpperCase() !== 'HAPUS') {
      setBulkConfirmOpen(true)
      return
    }
    setBulkConfirmOpen(false)
    setBulkConfirmText('')
    setBulkDeleting(true)
    const ids = [...selectedVisitIds]
    const failures: string[] = []
    try {
      for (let i = 0; i < ids.length; i += 100) {
        const batch = ids.slice(i, i + 100)
        const { error: deleteError } = await supabase.from('ckg_visits').delete().in('id', batch)
        if (deleteError) failures.push(deleteError.message)
        else {
          for (const id of batch) {
            const visit = visits.find((v) => v.id === id)
            await logAudit('visit', id, 'delete', { exam_date: visit?.exam_date ?? '', bulk: true })
          }
        }
      }
    } catch (err) {
      failures.push(err instanceof Error ? err.message : 'koneksi bermasalah')
    } finally {
      setBulkDeleting(false)
    }
    setSelectedVisitIds([])
    setViewVisit(null)
    if (failures.length > 0) window.alert(`Sebagian gagal menghapus: ${failures.join('; ')}`)
    await loadAll()
  }

  // ---------- Master Posyandu (tabel master existing yang sama) ----------
  function openMasterForm(item?: Record<string, any>) {
    setMasterEditing(item ?? null)
    setMasterName(item?.name ?? '')
    setMasterWilayah(item?.wilayah ?? '')
    setMasterKaderId(item?.kader_id ?? '')
    setMasterFormOpen(true)
    setError('')
    window.setTimeout(() => {
      masterFormRef.current?.scrollIntoView({ block: 'start' })
      masterFormRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true })
    }, 50)
  }

  async function submitMaster(event: FormEvent) {
    event.preventDefault()
    if (!supabase) return
    const name = masterName.trim()
    if (!name) { setError('Nama posyandu wajib diisi.'); return }
    if (!masterWilayah) { setError('Wilayah posyandu wajib dipilih.'); return }
    setSubmitting(true)
    setError('')
    try {
      if (masterEditing) {
        const { error: updateError } = await supabase
          .from('posyandu').update({ name, wilayah: masterWilayah, kader_id: masterKaderId || null }).eq('id', masterEditing.id)
        if (updateError) throw updateError
      } else {
        const { error: insertError } = await supabase
          .from('posyandu').insert({ name, wilayah: masterWilayah, kader_id: masterKaderId || null, created_by: profile?.id ?? null })
        if (insertError) throw insertError
      }
      setMasterFormOpen(false)
      setMasterEditing(null)
      setMasterSearch('')
      setMasterWilayahFilter('')
      setPosyanduList(sortPosyanduNatural(await fetchAllRows<Record<string, any>>('posyandu', '*', undefined, { column: 'name', ascending: true })))
    } catch (err) {
      const message = err instanceof Error ? err.message : (err as { message?: string })?.message ?? 'kesalahan tidak diketahali'
      setError(message.includes('idx_posyandu_wilayah_name') || message.includes('duplicate')
        ? 'Nama posyandu tersebut sudah ada di wilayah itu.'
        : `Gagal menyimpan posyandu: ${message}`)
    } finally {
      setSubmitting(false)
    }
  }

  async function deleteMaster(item: Record<string, any>) {
    if (!supabase) return
    if (!window.confirm(`Hapus posyandu "${item.name}"? Kunjungan yang memakainya tetap tersimpan.`)) return
    try {
      const { error: deleteError } = await supabase.from('posyandu').delete().eq('id', item.id)
      if (deleteError) throw deleteError
      setPosyanduList(sortPosyanduNatural(await fetchAllRows<Record<string, any>>('posyandu', '*', undefined, { column: 'name', ascending: true })))
    } catch (err) {
      window.alert(`Gagal menghapus: ${err instanceof Error ? err.message : 'koneksi bermasalah'}`)
    }
  }

  async function openChildDetail(child: Record<string, any>) {
    setDetailChild(child)
    setDetailAudits([])
    if (!supabase) return
    try {
      const visitIds = visits.filter((v) => v.child_id === child.id).map((v) => v.id)
      const { data } = await supabase
        .from('ckg_audit_log').select('*')
        .or(`entity_id.eq.${child.id}${visitIds.length ? `,entity_id.in.(${visitIds.join(',')})` : ''}`)
        .order('created_at', { ascending: false })
        .limit(30)
      setDetailAudits((data ?? []) as Record<string, any>[])
    } catch {
      setDetailAudits([])
    }
  }

  // ---------- Widget bentuk pendek (pola modul Posyandu) ----------
  const textField = (key: string, label: string, props: Record<string, unknown> = {}) => {
    const { className, ...inputProps } = props
    return (
      <label className={typeof className === 'string' ? className : undefined}>
        {label}
        <input value={formData[key] ?? ''} onChange={(e) => set(key, e.target.value)} {...inputProps} />
      </label>
    )
  }
  const numberField = (key: string, label: string, unit?: string, className?: string) => (
    <label className={className}>{label}{unit ? ` (${unit})` : ''}
      <input inputMode="decimal" placeholder="Angka" value={formData[key] ?? ''} onChange={(e) => set(key, e.target.value)} />
    </label>
  )
  const selectField = (key: string, label: string, options: string[], hint = '— pilih —', className?: string) => (
    <label className={className}>{label}
      <select value={formData[key] ?? ''} onChange={(e) => set(key, e.target.value)}>
        <option value="">{hint}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  )
  const yesNoField = (key: string, label: string, className?: string) => selectField(key, label, [...CKG_YES_NO], '— pilih —', className)
  // Jawaban terangka: 1 = Ya, 2 = Tidak (blok Pengukuran Pertumbuhan).
  const numYesNoField = (key: string, label: string, className?: string) => selectField(key, label, [...CKG_NUM_YES_NO], '— pilih —', className)
  const adaTidakField = (key: string, label: string) => selectField(key, label, ['Tidak Ada', 'Ada'])

  const childPosyanduOptions = posyanduList.filter((item) =>
    (!formData.wilayah || item.wilayah === formData.wilayah) && kaderPosyanduVisible(item))

  const formAgeParts = posyanduAgeParts(
    String(formData.birth_date ?? ''),
    String(formData.exam_date ?? '') || new Date().toISOString().split('T')[0],
  )
  const formAgeText = posyanduAgeText(formAgeParts)
  const completeness = (() => {
    const keys = [...CKG_MEASUREMENT_KEYS, ...CKG_SCREENING_KEYS] as string[]
    const filled = keys.filter((key) => formData[key] !== null && formData[key] !== undefined && String(formData[key]) !== '').length
    return { filled, total: keys.length, pct: Math.round((filled / keys.length) * 100) }
  })()

  const dash = (value: unknown) => (value === null || value === undefined || value === '' ? '-' : String(value))
  const todayIso = () => new Date().toISOString().split('T')[0]
  const ageTextFrom = (birthDate: string, refDate: string) =>
    dash(posyanduAgeText(posyanduAgeParts(birthDate ?? '', refDate ?? '')))

  const latestVisitByChild = useMemo(() => {
    const map = new Map<string, Record<string, any>>()
    for (const visit of visits) {
      const current = map.get(visit.child_id)
      if (!current || String(visit.exam_date ?? '') > String(current.exam_date ?? '')) map.set(visit.child_id, visit)
    }
    return map
  }, [visits])

  // ---------- Data turunan untuk daftar & laporan ----------
  const umurnya = (child: Record<string, any>) => ageTextFrom(child.birth_date ?? '', todayIso())

  const anakList = children_.filter((child) => {
    const q = anakQuery.trim().toLowerCase()
    if (!q) return true
    const parent = child.parent_id ? parentsById.get(child.parent_id) : undefined
    return String(child.full_name ?? '').toLowerCase().includes(q)
      || String(child.nik ?? '').includes(q)
      || String(parent?.full_name ?? '').toLowerCase().includes(q)
      || String(parent?.nik ?? '').includes(q)
      || String(parent?.kk_number ?? '').includes(q)
  })

  // Daftar Kunjungan: filter tanggal/wilayah + pencarian bebas (mengabaikan tanggal).
  const filteredVisits = visits.filter((item) => {
    if (filterKelurahanId && item.kelurahan_id !== filterKelurahanId) return false
    if (filterRwId && item.rw_id !== filterRwId) return false
    if (filterRtId && item.rt_id !== filterRtId) return false
    if (filterPosyandu && item.posyandu_id !== filterPosyandu) return false
    const hasKeyword = searchQuery.trim().length > 0
    if (!hasKeyword && !inISODateRange(item.exam_date, filterStart, filterEnd)) return false
    if (!hasKeyword) return true
    const keyword = searchQuery.toLowerCase()
    const child = childrenById.get(item.child_id)
    const parent = child?.parent_id ? parentsById.get(child.parent_id) : undefined
    const kelurahanName = kelurahan.find((k) => k.id === item.kelurahan_id)?.name ?? ''
    const rwName = item.rw_id ? rw.find((r) => r.id === item.rw_id)?.name ?? '' : ''
    const rtName = item.rt_id ? rt.find((r) => r.id === item.rt_id)?.name ?? '' : ''
    return String(child?.full_name ?? '').toLowerCase().includes(keyword)
      || String(child?.nik ?? '').includes(keyword)
      || String(child?.birth_date ?? '').includes(keyword)
      || String(child?.gender ?? '').toLowerCase().includes(keyword)
      || String(parent?.full_name ?? '').toLowerCase().includes(keyword)
      || String(parent?.nik ?? '').includes(keyword)
      || String(parent?.kk_number ?? '').includes(keyword)
      || String(parent?.phone ?? '').includes(keyword)
      || String(item.exam_date ?? '').includes(keyword)
      || String(item.status ?? '').toLowerCase().includes(keyword)
      || String(item.patient_target ?? '').toLowerCase().includes(keyword)
      || String(item.wilayah ?? '').toLowerCase().includes(keyword)
      || posyanduName(item.posyandu_id).toLowerCase().includes(keyword)
      || kelurahanName.toLowerCase().includes(keyword)
      || rwName.toLowerCase().includes(keyword)
      || rtName.toLowerCase().includes(keyword)
      || String(item.hearing_ability ?? '').toLowerCase().includes(keyword)
      || String(item.vision_ability ?? '').toLowerCase().includes(keyword)
      || String(item.cough_status ?? '').toLowerCase().includes(keyword)
      || String(item.leprosy_status ?? '').toLowerCase().includes(keyword)
      || String(item.scabies_status ?? '').toLowerCase().includes(keyword)
  })

  // Pagination tabel hasil: 1.000 baris per halaman (pola CKG & POSBINDU/Entry Data).
  const CKG_ANAK_PAGE_SIZE = 1000
  const totalPages = Math.max(1, Math.ceil(filteredVisits.length / CKG_ANAK_PAGE_SIZE))
  const safePage = Math.min(tablePage, totalPages)
  const pageStartIndex = (safePage - 1) * CKG_ANAK_PAGE_SIZE
  const pageVisits = filteredVisits.slice(pageStartIndex, pageStartIndex + CKG_ANAK_PAGE_SIZE)
  const pageAllSelected = pageVisits.length > 0 && pageVisits.every((item) => selectedVisitIds.includes(item.id))
  const selectedVisitSet = new Set(selectedVisitIds)
  const filterRwOptions = kaderRw.filter((item) => !filterKelurahanId || item.kelurahanId === filterKelurahanId)
  const filterRtOptions = kaderRt.filter((item) => (!filterKelurahanId || item.kelurahanId === filterKelurahanId) && (!filterRwId || item.rwId === filterRwId))
  const filterWilayahName = filterKelurahanId
    ? (kelurahan.find((item) => item.id === filterKelurahanId)?.name ?? '')
    : ''
  const filterPosyanduOptions = posyanduList.filter((item) =>
    (!filterWilayahName || item.wilayah.toLowerCase() === filterWilayahName.toLowerCase()) && kaderPosyanduVisible(item))

  function toggleSelectVisit(visitId: string) {
    setNotice(null)
    setSelectedVisitIds((prev) => prev.includes(visitId) ? prev.filter((id) => id !== visitId) : [...prev, visitId])
  }

  function toggleSelectVisitPage() {
    setNotice(null)
    const pageIds = pageVisits.map((item) => item.id)
    setSelectedVisitIds((prev) => pageAllSelected
      ? prev.filter((id) => !pageIds.includes(id))
      : Array.from(new Set([...prev, ...pageIds])))
  }

  function clearVisitSelection() {
    setSelectedVisitIds([])
    setBulkConfirmOpen(false)
    setBulkConfirmText('')
    setNotice(null)
  }

  // Pencarian bebas master posyandu: langsung menyaring saat mengetik.
  const masterKeyword = masterSearch.trim().toLowerCase()
  const filteredPosyanduList = posyanduList.filter((item) => {
    if (masterWilayahFilter && item.wilayah !== masterWilayahFilter) return false
    if (isKader && profile?.kelurahanId) {
      const kaderWilayahName = wilayahFromKelurahan(profile.kelurahanId)
      if (kaderWilayahName && item.wilayah !== kaderWilayahName) return false
    }
    if (!kaderPosyanduVisible(item)) return false
    if (!masterKeyword) return true
    const kaderName = item.kader_id ? kaderList.find((k) => k.id === item.kader_id)?.full_name ?? '' : ''
    const kaderUsername = item.kader_id ? kaderList.find((k) => k.id === item.kader_id)?.username ?? '' : ''
    return String(item.name ?? '').toLowerCase().includes(masterKeyword)
      || String(item.wilayah ?? '').toLowerCase().includes(masterKeyword)
      || kaderName.toLowerCase().includes(masterKeyword)
      || kaderUsername.toLowerCase().includes(masterKeyword)
  })

  const screeningFilled = (visit: Record<string, any>) =>
    CKG_SCREENING_KEYS.some((key) => visit[key] !== null && visit[key] !== undefined && visit[key] !== '')
  const measured = (visit: Record<string, any>) =>
    visit.body_length_cm !== null && visit.body_length_cm !== undefined && visit.body_length_cm !== ''
    || visit.weight_kg !== null && visit.weight_kg !== undefined && visit.weight_kg !== ''

  // Filter dashboard/laporan
  const dashVisits = visits.filter((v) => {
    if (dashStart && String(v.exam_date ?? '') < dashStart) return false
    if (dashEnd && String(v.exam_date ?? '') > dashEnd) return false
    if (dashKelurahanId && v.kelurahan_id !== dashKelurahanId) return false
    if (dashRwId && v.rw_id !== dashRwId) return false
    if (dashRtId && v.rt_id !== dashRtId) return false
    if (dashPosyanduId && v.posyandu_id !== dashPosyanduId) return false
    if (dashKaderId && posyanduById.get(v.posyandu_id)?.kader_id !== dashKaderId) return false
    return true
  })
  const dashFinal = dashVisits.filter((v) => v.status !== 'draft')
  const dashAnakIds = new Set(dashFinal.map((v) => v.child_id))
  const dashBaru = dashFinal.filter((v) => v.patient_target === 'Baru').length
  const dashLama = dashFinal.filter((v) => v.patient_target === 'Lama').length
  const dashDiukur = new Set(dashFinal.filter(measured).map((v) => v.child_id)).size
  const dashSkrining = new Set(dashFinal.filter(screeningFilled).map((v) => v.child_id)).size
  const dashDraft = dashVisits.filter((v) => v.status === 'draft').length
  const dashLengkap = (() => {
    if (dashFinal.length === 0) return 0
    const keys = [...CKG_MEASUREMENT_KEYS, ...CKG_SCREENING_KEYS] as string[]
    const filled = dashFinal.reduce((sum, v) => sum + keys.filter((k) => v[k] !== null && v[k] !== undefined && v[k] !== '').length, 0)
    return Math.round((filled / (dashFinal.length * keys.length)) * 100)
  })()
  const dashScreeningRecap: { label: string; positif: number }[] = [
    { label: 'Daya dengar menyimpang', positif: dashFinal.filter((v) => v.hearing_ability === 'Ada Kemungkinan Penyimpangan').length },
    { label: 'Daya lihat kurang', positif: dashFinal.filter((v) => v.vision_ability === 'Kurang').length },
    { label: 'Serumen impaksi', positif: dashFinal.filter((v) => v.cerumen_impaction === 'Ada').length },
    { label: 'Infeksi telinga', positif: dashFinal.filter((v) => v.ear_infection === 'Ada').length },
    { label: 'Curiga kelainan mata', positif: dashFinal.filter((v) => v.eye_condition === 'Curiga Kelainan Mata').length },
    { label: 'Gigi karies (> 0)', positif: dashFinal.filter((v) => (v.caries_count ?? 0) > 0).length },
    { label: 'Batuk ≥ 2 minggu', positif: dashFinal.filter((v) => v.cough_status && v.cough_status !== 'Tidak Batuk').length },
    { label: 'Disabilitas', positif: dashFinal.filter((v) => v.disability_status === 'Disabilitas').length },
  ]
  const dashMonths = (() => {
    const start = new Date(`${dashStart || todayIso()}T00:00:00`)
    const end = new Date(`${dashEnd || todayIso()}T00:00:00`)
    const out: { start: string; label: string; count: number }[] = []
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1)
    while (cursor <= end && out.length < 24) {
      const y = cursor.getFullYear()
      const m = String(cursor.getMonth() + 1).padStart(2, '0')
      const prefix = `${y}-${m}`
      out.push({
        start: prefix,
        label: cursor.toLocaleDateString('id-ID', { month: 'short' }),
        count: dashFinal.filter((v) => String(v.exam_date ?? '').startsWith(prefix)).length,
      })
      cursor.setMonth(cursor.getMonth() + 1)
    }
    return out
  })()
  const dashMaxMonth = Math.max(1, ...dashMonths.map((m) => m.count))

  // Monitoring & laporan per posyandu (kader: hanya posyandu dalam cakupannya)
  const scopedPosyandu = posyanduList.filter((p) => {
    if (!kaderPosyanduVisible(p)) return false
    if (isKader && profile?.kelurahanId) {
      const w = wilayahFromKelurahan(profile.kelurahanId)
      if (w && p.wilayah !== w) return false
    }
    return true
  })
  const recapByPosyandu = scopedPosyandu.map((p) => {
    const pv = dashFinal.filter((v) => v.posyandu_id === p.id)
    const drafts = dashVisits.filter((v) => v.posyandu_id === p.id && v.status === 'draft').length
    return {
      posyandu: p,
      kader: kaderName(p.kader_id ?? ''),
      anakUnik: new Set(pv.map((v) => v.child_id)).size,
      kunjungan: pv.length,
      baru: pv.filter((v) => v.patient_target === 'Baru').length,
      lama: pv.filter((v) => v.patient_target === 'Lama').length,
      diukur: new Set(pv.filter(measured).map((v) => v.child_id)).size,
      skrining: new Set(pv.filter(screeningFilled).map((v) => v.child_id)).size,
      draft: drafts,
      terakhir: pv.length ? pv.map((v) => String(v.exam_date ?? '')).sort().slice(-1)[0] : '-',
    }
  })

  function exportLaporanExcel() {
    const header = ['No', 'Posyandu', 'Wilayah', 'Nama Kader', 'Anak Unik', 'Kunjungan', 'Sasaran Baru', 'Sasaran Lama', 'Anak Diukur', 'Anak Skrining', 'Draft', 'Terakhir Diukur']
    const rows = recapByPosyandu.map((r, i) => [
      i + 1, r.posyandu.name, r.posyandu.wilayah, r.kader === '-' ? '' : r.kader,
      r.anakUnik, r.kunjungan, r.baru, r.lama, r.diukur, r.skrining, r.draft, r.terakhir === '-' ? '' : r.terakhir,
    ])
    exportToExcel({ fileName: `laporan_ckg_posyandu_${todayIso()}.xlsx`, sheetName: 'CKG & POSYANDU', header, rows })
  }

  // Header & baris detail lengkap kunjungan anak (satu baris per kunjungan:
  // identitas anak, orang tua, pengukuran, dan seluruh skrining) — dipakai
  // export header (mengikuti filter Daftar Kunjungan) dan Export Detail Laporan
  // (mengikuti filter Dashboard).
  const CKG_ANAK_DETAIL_HEADER = [
    'No', 'Tanggal Ukur', 'Status', 'Sasaran', 'Kelurahan', 'RW', 'RT', 'Nama Posyandu',
    'Nama Anak', 'NIK Anak', 'Tanggal Lahir', 'Umur', 'Jenis Kelamin', 'Anak-ke', 'Usia Hamil (minggu)',
    'Berat Lahir (kg)', 'Panjang Lahir (cm)', 'Lingkar Kepala Lahir (cm)', 'KIA', 'KIA Bayi Kecil', 'IMD',
    'Nama Orang Tua', 'NIK Orang Tua', 'No. KK', 'HP Orang Tua', 'Alamat',
    'TB/PB (cm)', 'Cara Ukur', 'BB (kg)', 'Vit A', 'ASI 1', 'ASI 2', 'ASI 3', 'ASI 4', 'ASI 5', 'ASI 6',
    'LILA (cm)', 'Lingkar Kepala (cm)', 'Kelas Ibu Balita', 'Punya BPJS', 'Air Bersih', 'Jamban Sehat',
    'Imunisasi', 'Ada yang Merokok', 'Riwayat Kecacingan', 'Riwayat Ibu KEK', 'Penyakit Penyerta',
    'Riwayat Gula Darah', 'Demografi Anak', 'Penyakit Kusta', 'Frambusia/Papiloma', 'Scabies',
    'Daya Dengar', 'Daya Lihat', 'Serumen Impaksi', 'Infeksi Telinga', 'Kondisi Mata',
    'Jumlah Gigi Karies', 'Batuk (TB)', 'BB Turun 2 Bulan', 'Demam > 2 Minggu', 'Lesu/Kurang Aktif',
    'Pembesaran KGB', 'Radiologi Toraks',
  ]

  function buildVisitDetailRows(list: Record<string, any>[]) {
    const v = (visit: Record<string, any>, key: string) => (visit[key] === null || visit[key] === undefined ? '' : visit[key])
    return list.map((visit, index) => {
      const child = childrenById.get(visit.child_id)
      const parent = child?.parent_id ? parentsById.get(child.parent_id) : undefined
      const umur = visit.age_years !== null && visit.age_years !== undefined && visit.age_years !== ''
        ? `${visit.age_years} Tahun ${visit.age_months ?? '-'} Bulan ${visit.age_days ?? '-'} Hari`
        : posyanduAgeText(posyanduAgeParts(child?.birth_date ?? '', visit.exam_date ?? ''))
      return [
        index + 1,
        visit.exam_date ?? '',
        visit.status ?? '',
        v(visit, 'patient_target'),
        kelName(visit.kelurahan_id ?? ''),
        visit.rw_id ? (rw.find((r) => r.id === visit.rw_id)?.name ?? '') : '',
        visit.rt_id ? (rt.find((r) => r.id === visit.rt_id)?.name ?? '') : '',
        posyanduName(visit.posyandu_id ?? ''),
        child?.full_name ?? '',
        child?.nik ?? '',
        child?.birth_date ?? '',
        umur,
        child?.gender ?? '',
        child?.child_order ?? '',
        child?.pregnancy_age ?? '',
        child?.birth_weight_kg ?? '',
        child?.birth_length_cm ?? '',
        child?.birth_head_circ_cm ?? '',
        child?.kia ?? '',
        child?.kia_small_baby ?? '',
        child?.imd ?? '',
        parent?.full_name ?? '',
        parent?.nik ?? '',
        parent?.kk_number ?? '',
        parent?.phone ?? '',
        parent?.address ?? '',
        v(visit, 'body_length_cm'),
        v(visit, 'measuring_method'),
        v(visit, 'weight_kg'),
        v(visit, 'vitamin_a'),
        v(visit, 'asi_month_1'),
        v(visit, 'asi_month_2'),
        v(visit, 'asi_month_3'),
        v(visit, 'asi_month_4'),
        v(visit, 'asi_month_5'),
        v(visit, 'asi_month_6'),
        v(visit, 'arm_cm'),
        v(visit, 'head_circ_cm'),
        ckgNumText(visit.mother_toddler_class),
        ckgNumText(visit.has_bpjs),
        ckgNumText(visit.clean_water),
        ckgNumText(visit.healthy_latrine),
        ckgNumText(visit.immunization),
        ckgNumText(visit.household_smoker),
        ckgNumText(visit.deworming_history),
        ckgNumText(visit.mother_kek_history),
        ckgNumText(visit.comorbid),
        v(visit, 'blood_sugar_history'),
        v(visit, 'disability_status'),
        v(visit, 'leprosy_status'),
        v(visit, 'frambusia_status'),
        v(visit, 'scabies_status'),
        v(visit, 'hearing_ability'),
        v(visit, 'vision_ability'),
        v(visit, 'cerumen_impaction'),
        v(visit, 'ear_infection'),
        v(visit, 'eye_condition'),
        v(visit, 'caries_count'),
        v(visit, 'cough_status'),
        v(visit, 'weight_loss_2mo'),
        v(visit, 'prolonged_fever'),
        v(visit, 'lethargic'),
        v(visit, 'lymph_node_enlargement'),
        v(visit, 'chest_xray'),
      ]
    })
  }

  // Export header (pola CKG & POSBINDU): mengikuti filter Daftar Kunjungan yang
  // aktif (termasuk filter tanggal) dan memuat detail lengkap per kunjungan.
  function exportExcel() {
    if (filteredVisits.length === 0) { window.alert('Tidak ada data kunjungan untuk diexport.'); return }
    exportToExcel({
      fileName: `ckg_posyandu_anak_${todayIso()}.xlsx`,
      sheetName: 'CKG & POSYANDU Anak',
      header: CKG_ANAK_DETAIL_HEADER,
      rows: buildVisitDetailRows(filteredVisits),
    })
  }

  // Export Detail di tab Laporan: mengikuti filter dashboard (periode & wilayah).
  function exportLaporanDetailExcel() {
    if (dashFinal.length === 0) { window.alert('Tidak ada data kunjungan final pada filter dashboard untuk diexport.'); return }
    exportToExcel({
      fileName: `detail_ckg_posyandu_${todayIso()}.xlsx`,
      sheetName: 'Detail Kunjungan Anak',
      header: CKG_ANAK_DETAIL_HEADER,
      rows: buildVisitDetailRows(dashFinal),
    })
  }

  // ---------- Import massal (template Excel) ----------
  async function parseCkgAnakImportRows(rows: unknown[][]): Promise<{ parsed: CkgAnakImportRow[]; errors: string[]; warnings: string[] }> {
    const errors: string[] = []
    const warnings: string[] = []
    const header = (rows[0] ?? []).map((h) => String(h ?? '').trim())
    const colIndex: Record<string, number> = {}
    header.forEach((h, i) => { if (h && colIndex[h] === undefined) colIndex[h] = i })
    const missing = CKG_ANAK_REQUIRED_IMPORT_HEADERS.filter((h) => colIndex[h] === undefined)
    if (missing.length > 0) return { parsed: [], errors: [`Header wajib tidak ditemukan: ${missing.join(', ')}. Kolom lain opsional dan boleh tidak disertakan.`], warnings }
    const unknown = header.filter((h) => h && !CKG_ANAK_IMPORT_FIELD_BY_HEADER.has(h))
    if (unknown.length > 0) return { parsed: [], errors: [`Header tidak dikenal: ${unknown.join(', ')}. Hapus kolom ini atau gunakan template terbaru.`], warnings }

    const cellOf = (r: unknown[], name: string): unknown => {
      const v = r[colIndex[name]]
      return v === null || v === undefined ? '' : v
    }

    const parsed: CkgAnakImportRow[] = []
    const seenNik = new Map<string, number>()
    rows.slice(1).forEach((r, i) => {
      const rowArray = r as unknown[]
      if (rowArray.every((v) => String(v ?? '').trim() === '')) return
      const prefix = `Baris ${i + 2}:`
      let rowError = false

      const textOf = (name: string): string => cleanImportText(cellOf(rowArray, name))
      const enumOf = (name: string): string => {
        const raw = textOf(name)
        if (!raw) return ''
        const options = CKG_ANAK_IMPORT_FIELD_BY_HEADER.get(name)?.options ?? []
        const match = options.find((o) => o.toLowerCase() === raw.toLowerCase())
        if (match) return match
        // Kompatibilitas file lama: kolom terangka (1/2) masih menerima Ya/Tidak.
        const legacy = options.length === 2 && options.includes('1') && options.includes('2') ? ckgNumAnswer(raw) : ''
        if (legacy) return legacy
        errors.push(`${prefix} ${name} "${raw}" tidak dikenal. Pilihan: ${options.join(', ')}.`); rowError = true; return ''
      }
      const numOf = (name: string): number | null => {
        const raw = textOf(name)
        if (!raw) return null
        const spec = CKG_ANAK_IMPORT_FIELD_BY_HEADER.get(name)
        const value = posyanduNumber(raw)
        if (value === null) { errors.push(`${prefix} ${name} harus berupa angka.`); rowError = true; return null }
        if (spec?.kind === 'integer' && !Number.isInteger(value)) { errors.push(`${prefix} ${name} harus bilangan bulat.`); rowError = true; return null }
        if (spec?.min !== undefined && value < spec.min) { errors.push(`${prefix} ${name} tidak boleh kurang dari ${spec.min}.`); rowError = true; return null }
        if (spec?.max !== undefined && value > spec.max) { errors.push(`${prefix} ${name} tidak boleh lebih dari ${spec.max}.`); rowError = true; return null }
        return value
      }
      const dateOf = (name: string, required: boolean): string => {
        const raw = cleanImportText(cellOf(rowArray, name))
        if (!raw) { if (required) errors.push(`${prefix} ${name} wajib diisi (format YYYY-MM-DD).`); return '' }
        const iso = parseImportDate(raw)
        if (!iso) { errors.push(`${prefix} ${name} tidak valid (format YYYY-MM-DD).`); rowError = true; return '' }
        return iso
      }

      // ===== 1. Identitas Anak & Lokasi =====
      const examDate = dateOf('Tanggal Ukur', true)
      if (!examDate) return
      const kelNameInput = textOf('Kelurahan')
      const kel = kelurahan.find((k) => cleanImportText(k.name).toLowerCase() === kelNameInput.toLowerCase())
      if (!kel) { errors.push(`${prefix} Kelurahan "${kelNameInput || '-'}" tidak ditemukan.`); return }
      const wilayah = wilayahFromKelurahan(kel.id)
      if (!wilayah) { errors.push(`${prefix} ${kel.name} bukan wilayah posyandu (Padasuka/Setiamanah).`); return }
      if (isKader && profile?.kelurahanId && kel.id !== profile.kelurahanId) { errors.push(`${prefix} di luar wilayah Anda.`); return }

      let rwId = ''
      const rwNameInput = textOf('RW')
      if (rwNameInput) {
        const rwInKel = rw.filter((w) => w.kelurahanId === kel.id)
        const rwItem = rwInKel.find((w) => cleanImportText(w.name) === rwNameInput)
          ?? rwInKel.find((w) => normalizeRegionNumber(w.name) === normalizeRegionNumber(rwNameInput))
        if (!rwItem) { errors.push(`${prefix} RW "${rwNameInput}" tidak ditemukan di kelurahan ${kel.name}.`); return }
        if (isKader && profile?.rwId && rwItem.id !== profile.rwId) { errors.push(`${prefix} di luar wilayah Anda.`); return }
        rwId = rwItem.id
      } else if (isKader && profile?.rwId) {
        rwId = profile.rwId
      }
      let rtId = ''
      const rtNameInput = textOf('RT')
      if (rtNameInput) {
        const rtScope = rwId
          ? rt.filter((t) => t.rwId === rwId)
          : rt.filter((t) => rw.find((w) => w.id === t.rwId)?.kelurahanId === kel.id)
        const rtItem = rtScope.find((t) => cleanImportText(t.name) === rtNameInput)
          ?? rtScope.find((t) => normalizeRegionNumber(t.name) === normalizeRegionNumber(rtNameInput))
        if (!rtItem) { errors.push(`${prefix} RT "${rtNameInput}" tidak ditemukan di ${rwId ? 'RW tersebut' : `kelurahan ${kel.name}`}.`); return }
        if (kaderRtIdSet && kaderRtIdSet.size > 0 && !kaderRtIdSet.has(rtItem.id)) { errors.push(`${prefix} di luar wilayah Anda.`); return }
        rtId = rtItem.id
      } else if (isKader) {
        rtId = kaderDefaultRtId
      }

      const posNameInput = textOf('Nama Posyandu')
      const pos = posyanduList.find((p) =>
        p.wilayah === wilayah
        && cleanImportText(p.name).toLowerCase() === posNameInput.toLowerCase()
        && kaderPosyanduVisible(p))
      if (!pos) { errors.push(`${prefix} Nama Posyandu "${posNameInput || '-'}" tidak ditemukan di wilayah ${wilayah}.`); return }

      const fullName = textOf('Nama Anak')
      if (!fullName) { errors.push(`${prefix} Nama Anak wajib diisi.`); return }
      const nik = cleanImportText(cellOf(rowArray, 'NIK Anak'))
      if (!/^\d{16}$/.test(nik)) { errors.push(`${prefix} NIK Anak harus 16 digit angka.`); return }
      const birthDate = dateOf('Tanggal Lahir', false)
      if (birthDate && posyanduAgeParts(birthDate, examDate) === null) {
        errors.push(`${prefix} Tanggal Lahir tidak boleh melebihi tanggal ukur.`)
        return
      }
      const parentNik = cleanImportText(cellOf(rowArray, 'NIK Orang Tua'))
      if (parentNik && !/^\d{16}$/.test(parentNik)) {
        errors.push(`${prefix} NIK Orang Tua harus 16 digit angka.`)
        rowError = true
      }
      if (rowError) return

      const form: CkgAnakForm = {
        ...emptyCkgAnakForm(),
        exam_date: examDate,
        status: enumOf('Status') || 'final',
        patient_target: enumOf('Sasaran'),
        kelurahan_id: kel.id,
        wilayah,
        rw_id: rwId,
        rt_id: rtId,
        posyandu_id: pos.id,
        nik,
        full_name: fullName,
        birth_date: birthDate,
        gender: enumOf('Jenis Kelamin'),
        child_order: numOf('Anak-ke') ?? '',
        pregnancy_age: numOf('Usia Hamil (minggu)') ?? '',
        birth_weight_kg: numOf('Berat Lahir (kg)') ?? '',
        birth_length_cm: numOf('Panjang Lahir (cm)') ?? '',
        birth_head_circ_cm: numOf('Lingkar Kepala Lahir (cm)') ?? '',
        kia: enumOf('Punya KIA'),
        kia_small_baby: enumOf('KIA Bayi Kecil'),
        imd: enumOf('IMD'),
        parent_name: textOf('Nama Orang Tua'),
        parent_nik: parentNik,
        kk_number: textOf('No. KK').slice(0, 16),
        parent_phone: textOf('HP Orang Tua'),
        address: textOf('Alamat'),
        body_length_cm: numOf('TB / PB (cm)') ?? '',
        measuring_method: enumOf('Cara Ukur'),
        weight_kg: numOf('BB (kg)') ?? '',
        vitamin_a: enumOf('Vitamin A'),
        asi_month_1: enumOf('ASI Bulan 1'),
        asi_month_2: enumOf('ASI Bulan 2'),
        asi_month_3: enumOf('ASI Bulan 3'),
        asi_month_4: enumOf('ASI Bulan 4'),
        asi_month_5: enumOf('ASI Bulan 5'),
        asi_month_6: enumOf('ASI Bulan 6'),
        arm_cm: numOf('LILA (cm)') ?? '',
        head_circ_cm: numOf('Lingkar Kepala (cm)') ?? '',
        mother_toddler_class: enumOf('Kelas Ibu Balita'),
        has_bpjs: enumOf('Punya BPJS'),
        clean_water: enumOf('Air Bersih'),
        healthy_latrine: enumOf('Jamban Sehat'),
        immunization: enumOf('Imunisasi'),
        household_smoker: enumOf('Ada yang Merokok'),
        deworming_history: enumOf('Riwayat Kecacingan'),
        mother_kek_history: enumOf('Riwayat Ibu KEK'),
        comorbid: enumOf('Penyakit Penyerta'),
        blood_sugar_history: enumOf('Riwayat Gula Darah'),
        disability_status: enumOf('Demografi Anak'),
        leprosy_status: enumOf('Penyakit Kusta'),
        frambusia_status: enumOf('Frambusia / Papiloma (Kutil)'),
        scabies_status: enumOf('Scabies'),
        hearing_ability: enumOf('Daya Dengar'),
        vision_ability: enumOf('Daya Lihat'),
        cerumen_impaction: enumOf('Serumen Impaksi'),
        ear_infection: enumOf('Infeksi Telinga'),
        eye_condition: enumOf('Kondisi Mata'),
        caries_count: numOf('Jumlah Gigi Karies') ?? '',
        cough_status: enumOf('Pernah / Sedang Batuk'),
        weight_loss_2mo: enumOf('BB Turun / Tidak Naik 2 Bulan Terakhir'),
        prolonged_fever: enumOf('Sering Demam Lebih dari 2 Minggu'),
        lethargic: enumOf('Lesu, Anak Kurang Aktif Bermain'),
        lymph_node_enlargement: enumOf('Pembesaran Kelenjar Getah Bening'),
        chest_xray: enumOf('Dilakukan Pemeriksaan Radiologi Toraks'),
      }
      if (rowError) return

      const prevRow = seenNik.get(nik)
      if (prevRow) warnings.push(`${prefix} NIK Anak ${nik} sama dengan baris ${prevRow} — satu anak dipakai untuk beberapa kunjungan.`)
      else seenNik.set(nik, i + 2)
      parsed.push({ rowNum: i + 2, nik, fullName, form })
    })

    // NIK anak yang sudah ada di master → pakai data lama (peringatan).
    if (parsed.length > 0 && supabase) {
      const niks = [...new Set(parsed.map((p) => p.nik))]
      try {
        const { data } = await supabase.from('ckg_children').select('nik, full_name').in('nik', niks)
        const existing = new Map<string, string>(((data ?? []) as Record<string, any>[]).map((r) => [String(r.nik), String(r.full_name ?? '')]))
        niks.forEach((nik) => {
          const name = existing.get(nik)
          if (name) warnings.push(`NIK Anak ${nik} sudah terdaftar (${name}) — data anak lama akan dipakai ulang.`)
        })
      } catch {
        // Peringatan bersifat pelengkap; kegagalan lookup tidak menggagalkan parse.
      }
    }
    return { parsed, errors, warnings }
  }

  async function handleCkgAnakImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setImportErrors([])
    setImportWarnings([])
    setPendingImport(null)
    try {
      const buf = await file.arrayBuffer()
      // Dibaca dua kali: pass teks (raw:false) menjaga NIK/telepon tetap string,
      // pass cellDates menyediakan objek Date untuk kolom tanggal.
      const wb = XLSX.read(buf, { type: 'array', cellDates: true })
      const ws = wb.Sheets['Data'] ?? wb.Sheets[wb.SheetNames[0]]
      if (!ws) { setImportErrors(['Sheet tidak ditemukan di file.']); return }
      const stringRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: false }) as unknown[][]
      const dateRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '', raw: true }) as unknown[][]
      const DATE_HEADERS = new Set(['Tanggal Ukur', 'Tanggal Lahir'])
      const rows = stringRows.map((row, ri) => row.map((value, ci) => {
        const name = String(stringRows[0]?.[ci] ?? '').trim()
        if (!DATE_HEADERS.has(name)) return value
        const dateValue = dateRows[ri]?.[ci]
        if (dateValue instanceof Date && !Number.isNaN(dateValue.getTime())) {
          return `${dateValue.getUTCFullYear()}-${String(dateValue.getUTCMonth() + 1).padStart(2, '0')}-${String(dateValue.getUTCDate()).padStart(2, '0')}`
        }
        return dateValue ?? value
      }))
      const { parsed, errors, warnings } = await parseCkgAnakImportRows(rows)
      if (errors.length > 0) { setImportErrors(errors); return }
      if (parsed.length === 0) { setImportErrors(['Tidak ada baris data pada file.']); return }
      setImportWarnings(warnings)
      setPendingImport(parsed)
    } catch (err) {
      setImportErrors([err instanceof Error ? `Gagal membaca file: ${err.message}` : 'Gagal membaca file.'])
    } finally {
      if (ckgAnakImportRef.current) ckgAnakImportRef.current.value = ''
    }
  }

  async function executeCkgAnakImport() {
    if (!supabase || !profile || !pendingImport || pendingImport.length === 0) return
    setImporting(true)
    setImportProgress('')
    let saved = 0
    const failed: string[] = []
    try {
      for (let i = 0; i < pendingImport.length; i++) {
        const row = pendingImport[i]
        setImportProgress(`Menyimpan baris ${i + 1} dari ${pendingImport.length}…`)
        try {
          // 1) Orang tua — cari berdasarkan NIK (bila diisi), patch kolom terisi; buat baru bila belum ada.
          let parentId = ''
          const parentNik = String(row.form.parent_nik ?? '').trim()
          const parentPayload = {
            kk_number: String(row.form.kk_number ?? '').slice(0, 16),
            nik: parentNik,
            full_name: String(row.form.parent_name ?? '').trim(),
            phone: String(row.form.parent_phone ?? '').trim(),
            address: String(row.form.address ?? '').trim(),
          }
          if (parentNik) {
            const { data: existingParents, error: findParentError } = await supabase
              .from('ckg_parents').select('id').eq('nik', parentNik).limit(1)
            if (findParentError) throw findParentError
            parentId = (existingParents as { id: string }[] | null)?.[0]?.id ?? ''
          }
          if (parentId) {
            const patch: Record<string, unknown> = {}
            Object.entries(parentPayload).forEach(([key, value]) => {
              if (key === 'nik') return
              if (value === '') return
              patch[key] = value
            })
            if (Object.keys(patch).length > 0) {
              const { error: updateParentError } = await supabase.from('ckg_parents').update(patch).eq('id', parentId)
              if (updateParentError) throw updateParentError
            }
          } else if (parentPayload.full_name || parentNik || parentPayload.kk_number) {
            const { data: createdParent, error: insertParentError } = await supabase
              .from('ckg_parents')
              .insert({ ...parentPayload, created_by: profile.id })
              .select('id')
              .single()
            if (insertParentError) throw insertParentError
            if (!createdParent) throw new Error('Gagal menyimpan data orang tua.')
            parentId = createdParent.id
          }

          // 2) Anak — NIK unik; patch kolom terisi bila sudah ada.
          const childPayload = pickCkgFields(row.form, CKG_CHILD_COLUMNS)
          childPayload.parent_id = parentId || null
          const { data: existingChildRows, error: findChildError } = await supabase
            .from('ckg_children').select('id').eq('nik', row.nik).limit(1)
          if (findChildError) throw findChildError
          let childId = (existingChildRows as { id: string }[] | null)?.[0]?.id ?? ''
          if (childId) {
            const patch: Record<string, unknown> = {}
            Object.entries(childPayload).forEach(([key, value]) => {
              if (key === 'parent_id') { if (value) patch[key] = value; return }
              if (value === null || value === undefined || value === '') return
              patch[key] = value
            })
            if (Object.keys(patch).length > 0) {
              const { error: updateChildError } = await supabase.from('ckg_children').update(patch).eq('id', childId)
              if (updateChildError) throw updateChildError
            }
          } else {
            const { data: createdChild, error: insertChildError } = await supabase
              .from('ckg_children')
              .insert({ ...childPayload, created_by: profile.id })
              .select('id')
              .single()
            if (insertChildError) {
              const message = String(insertChildError.message ?? '')
              if (/unique|nik/i.test(message)) throw new Error('NIK Anak sudah terdaftar di luar cakupan Anda — tidak bisa dipakai ulang.')
              throw insertChildError
            }
            if (!createdChild) throw new Error('Gagal menyimpan data anak.')
            childId = createdChild.id
          }

          // 3) Kunjungan — satu baris = satu kunjungan baru.
          const examDate = String(row.form.exam_date ?? '')
          const birthDate = String(row.form.birth_date ?? '')
          const ageParts = birthDate ? posyanduAgeParts(birthDate, examDate) : null
          const visitPayload = pickCkgFields({
            ...normalizeCkgNumAnswers(row.form),
            status: String(row.form.status || 'final'),
            age_years: ageParts?.years ?? '',
            age_months: ageParts?.months ?? '',
            age_days: ageParts?.days ?? '',
          }, CKG_VISIT_COLUMNS)
          visitPayload.child_id = childId
          visitPayload.created_by = profile.id
          const { data: createdVisit, error: visitError } = await supabase
            .from('ckg_visits').insert(visitPayload).select('id').single()
          if (visitError) throw visitError
          if (createdVisit) await logAudit('visit', createdVisit.id, 'create', { exam_date: examDate, status: String(row.form.status || 'final'), import: true })
          saved++
        } catch (rowError) {
          const message = rowError instanceof Error ? rowError.message : 'gagal menyimpan'
          failed.push(`Baris ${row.rowNum} (${row.fullName}${row.nik ? `, NIK ${row.nik}` : ''}): ${message}`)
        }
      }
      await loadAll()
      setPendingImport(null)
      setImportWarnings([])
      if (failed.length > 0) {
        setImportErrors([`Import selesai: ${saved} kunjungan tersimpan, ${failed.length} baris gagal.`, ...failed])
      } else {
        window.alert(`Import selesai: ${saved} kunjungan tersimpan.`)
      }
    } finally {
      setImporting(false)
      setImportProgress('')
    }
  }

  if (loading) return <section className="master-page"><div className="empty-state"><span>🧒</span><h2>Memuat data CKG &amp; POSYANDU…</h2></div></section>

  // ==================== FORM ENTRY DATA ANAK ====================
  if (formOpen) {
    return <section className="master-page posyandu-form-page">
      <form className="entry-form compact-form posyandu-exam-form" onSubmit={(e) => { e.preventDefault(); void saveChildVisit('final') }} onKeyDown={(e) => moveFocusWithArrows(e, e.currentTarget)}>
        <div className="page-heading">
          <div>
            <p className="eyebrow">CKG &amp; POSYANDU</p>
            <h1>{editingVisitId ? 'Edit' : duplicateSourceLabel ? 'Duplicate' : 'Tambah'} Kunjungan Anak</h1>
            <p>Pendataan identitas, pengukuran pertumbuhan, dan skrining kesehatan anak.</p>
          </div>
          <button className="secondary" onClick={() => { setFormOpen(false); setError('') }} type="button">← Kembali ke daftar</button>
        </div>
        {error && <div className="error-message">{error}</div>}
        {nikInfo && (
          <div className="duplicate-banner" role="status">
            {nikInfo}
            {existingChild && (
              <> {' '}<button className="text-button" onClick={() => useExistingChild(existingChild)} type="button">Pakai data existing</button></>
            )}
          </div>
        )}
        {duplicateSourceLabel && (
          <div className="duplicate-banner" role="status">
            <strong>Salinan kunjungan {duplicateSourceLabel}.</strong>{' '}
            Seluruh isi kunjungan disalin sebagai <strong>kunjungan baru</strong> (data sumber tidak diubah).
            Periksa <strong>Tanggal Ukur</strong> di bawah — sudah terisi tanggal hari ini.
          </div>
        )}

        <nav className="posyandu-form-nav" aria-label="Navigasi bagian formulir">
          <span className="posyandu-form-nav-label">Bagian</span>
          <div className="posyandu-form-nav-links">
            {CKG_ANAK_FORM_SECTIONS.map((item) => (
              <button key={item.id} type="button" data-posyandu-nav={item.id}
                className={activeFormSection === item.id ? 'active' : ''}
                aria-current={activeFormSection === item.id ? 'true' : undefined}
                onClick={() => scrollToChildSection(item.id)}>
                <span>{item.number}</span>{item.label}
              </button>
            ))}
          </div>
        </nav>

        {/*1. Identitas Anak */}
        <section className="form-section posyandu-form-section" id="ckg-form-identitas">
          <h2 tabIndex={-1}>1. Identitas Anak</h2>
          <div className="form-grid posyandu-identity-grid">
            <div className="wide posyandu-span-12">
              <span className="field-title">Cari anak terdaftar (NIK, nama anak, nama orang tua, atau No. KK) — untuk Sasaran Lama</span>
              <input value={childQuery} onChange={(e) => setChildQuery(e.target.value)}
                placeholder="Ketik minimal 2 karakter untuk memakai data anak yang sudah ada…" />
              {childResults.length > 0 && (
                <ul className="posyandu-result-list">
                  {childResults.map((item) => {
                    const parent = item.parent_id ? parentsById.get(item.parent_id) : undefined
                    const latest = latestVisitByChild.get(item.id)
                    return (
                      <li key={item.id}>
                        <button onClick={() => useExistingChild(item)} type="button">
                          <strong>{item.full_name}</strong> · {item.nik}
                          <small>{parent ? `${parent.full_name || ''} · KK ${parent.kk_number || '-'}` : '-'} · {latest ? `${posyanduName(latest.posyandu_id)} · ${latest.exam_date}` : 'belum ada kunjungan'}</small>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
              {childQuery.trim().length >= 2 && childResults.length === 0 && (
                <small className="auth-info">Anak tidak ditemukan — data baru akan dibuat dengan NIK ini (Sasaran Baru).</small>
              )}
            </div>
            {selectField('patient_target', 'Sasaran', [...['Baru', 'Lama']], '— pilih —', 'posyandu-span-3')}
            {focusExamDate ? (
              <label className="is-duplicate-field posyandu-span-3">
                Tanggal Ukur
                <input ref={examDateRef} type="date" value={formData.exam_date ?? ''} onChange={(e) => set('exam_date', e.target.value)} required className="duplicate-date-input" />
                <small className="duplicate-hint">Tanggal hari ini — periksa/ubah dulu sebelum menyimpan.</small>
              </label>
            ) : textField('exam_date', 'Tanggal Ukur', { type: 'date', required: true, className: 'posyandu-span-3' })}
            <label className="posyandu-span-3">Wilayah Posyandu/Kelurahan
              <select value={formData.kelurahan_id ?? ''}
                onChange={(e) => {
                  const id = e.target.value
                  set('kelurahan_id', id)
                  set('wilayah', wilayahFromKelurahan(id))
                  set('rw_id', '')
                  set('rt_id', '')
                  set('posyandu_id', '')
                }}
                disabled={isKader && !!profile?.kelurahanId}>
                <option value="">Pilih kelurahan</option>
                {kaderKelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="posyandu-span-3">RW
              <select value={formData.rw_id ?? ''} onChange={(e) => { set('rw_id', e.target.value); set('rt_id', '') }}
                disabled={!formData.kelurahan_id || (isKader && !!profile?.rwId)}>
                <option value="">{formData.kelurahan_id ? 'Pilih RW' : 'Pilih kelurahan dulu'}</option>
                {kaderRw.filter((item) => !formData.kelurahan_id || item.kelurahanId === formData.kelurahan_id).map((item) => <option key={item.id} value={item.id}>RW {item.name}</option>)}
              </select>
            </label>
            <label className="posyandu-span-2">RT
              <select value={formData.rt_id ?? ''} onChange={(e) => set('rt_id', e.target.value)} disabled={!formData.rw_id}>
                <option value="">{formData.rw_id ? 'Pilih RT' : 'Pilih RW dulu'}</option>
                {kaderRt.filter((item) => !formData.rw_id || item.rwId === formData.rw_id).map((item) => <option key={item.id} value={item.id}>RT {item.name}</option>)}
              </select>
            </label>
            <label className="posyandu-span-3">Nama Posyandu
              <select value={formData.posyandu_id ?? ''} onChange={(e) => set('posyandu_id', e.target.value)} disabled={!formData.wilayah}>
                <option value="">{formData.wilayah ? 'Pilih posyandu' : 'Pilih wilayah/kelurahan dulu'}</option>
                {childPosyanduOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            {childPosyanduOptions.length === 0 && formData.wilayah && (
              <small className="auth-info" style={{ gridColumn: '1 / -1' }}>
                Belum ada posyandu untuk wilayah {formData.wilayah}. Tambahkan lewat tab “Master Posyandu” (bila akun Anda memiliki akses Master Posyandu).
              </small>
            )}
            {numberField('child_order', 'Anak-ke', undefined, 'posyandu-span-2')}
            {textField('birth_date', 'Tanggal Lahir', { type: 'date', className: 'posyandu-span-2' })}
            <label className="posyandu-span-3">Umur
              <input value={formAgeText} readOnly placeholder="Otomatis dari tanggal lahir" style={{ background: 'var(--bg, #f8fafc)' }} />
            </label>
            {selectField('gender', 'Jenis Kelamin', [...CKG_GENDER_OPTIONS], '— pilih —', 'posyandu-span-3')}
            {textField('kk_number', 'No. KK', { inputMode: 'numeric', maxLength: 16, placeholder: 'Maks. 16 digit', className: 'posyandu-span-3' })}
            <label className="posyandu-span-3">NIK Anak
              <input inputMode="numeric" maxLength={16} placeholder="16 digit angka"
                value={formData.nik ?? ''}
                onChange={(e) => set('nik', e.target.value.replace(/\D/g, '').slice(0, 16))}
                onBlur={(e) => void checkChildNik(e.target.value)} />
            </label>
            {textField('full_name', 'Nama Anak', { placeholder: 'Sesuai akta/KK', className: 'posyandu-span-3' })}
            {numberField('pregnancy_age', 'Usia Hamil (minggu)', undefined, 'posyandu-span-3')}
            {numberField('birth_weight_kg', 'Berat Lahir', 'kg', 'posyandu-span-3')}
            {numberField('birth_length_cm', 'Panjang Lahir', 'cm', 'posyandu-span-3')}
            {numberField('birth_head_circ_cm', 'Lingkar Kepala Lahir', 'cm', 'posyandu-span-3')}
            {yesNoField('kia', 'Punya KIA', 'posyandu-span-4')}
            {yesNoField('kia_small_baby', 'KIA Bayi Kecil', 'posyandu-span-4')}
            {yesNoField('imd', 'IMD', 'posyandu-span-4')}
            {textField('parent_name', 'Nama Orang Tua', { placeholder: 'Nama ibu/ayah', className: 'posyandu-span-5' })}
            <label className="posyandu-span-3">NIK Orang Tua
              <input inputMode="numeric" maxLength={16} placeholder="16 digit (boleh kosong)"
                value={formData.parent_nik ?? ''}
                onChange={(e) => set('parent_nik', e.target.value.replace(/\D/g, '').slice(0, 16))} />
            </label>
            {textField('parent_phone', 'HP Orang Tua', { inputMode: 'tel', placeholder: '08xxxxxxxxxx', className: 'posyandu-span-4' })}
            {textField('address', 'Alamat', { placeholder: 'Alamat rumah anak', className: 'posyandu-span-12' })}
          </div>
        </section>

        {/*2. Pengukuran Pertumbuhan */}
        <section className="form-section posyandu-form-section" id="ckg-form-pengukuran">
          <h2 tabIndex={-1}>2. Pengukuran Pertumbuhan</h2>
          <div className="form-grid">
            {numberField('body_length_cm', 'TB / PB', 'cm')}
            {selectField('measuring_method', 'Cara Ukur', ['1', '2'], '— pilih —')}
            {numberField('weight_kg', 'BB', 'kg')}
            {selectField('vitamin_a', 'Vitamin A', ['Merah', 'Biru'], '— pilih —')}
            {yesNoField('asi_month_1', 'ASI Bulan 1')}
            {yesNoField('asi_month_2', 'ASI Bulan 2')}
            {yesNoField('asi_month_3', 'ASI Bulan 3')}
            {yesNoField('asi_month_4', 'ASI Bulan 4')}
            {yesNoField('asi_month_5', 'ASI Bulan 5')}
            {yesNoField('asi_month_6', 'ASI Bulan 6')}
            {numberField('arm_cm', 'LILA', 'cm')}
            {numberField('head_circ_cm', 'Lingkar Kepala (LIKA)', 'cm')}
            {numYesNoField('mother_toddler_class', 'Kelas Ibu Balita')}
            {numYesNoField('has_bpjs', 'Punya BPJS')}
            {numYesNoField('clean_water', 'Air Bersih')}
            {numYesNoField('healthy_latrine', 'Jamban Sehat')}
            {numYesNoField('immunization', 'Imunisasi')}
            {numYesNoField('household_smoker', 'Ada yang Merokok')}
            {numYesNoField('deworming_history', 'Riwayat Kecacingan')}
            {numYesNoField('mother_kek_history', 'Riwayat Ibu KEK')}
            {numYesNoField('comorbid', 'Penyakit Penyerta')}
          </div>
        </section>

        {/*3. Faktor Risiko Gula */}
        <section className="form-section posyandu-form-section" id="ckg-form-risiko">
          <h2 tabIndex={-1}>3. Faktor Risiko Gula</h2>
          <div className="form-grid">
            {yesNoField('blood_sugar_history', 'Ada Riwayat Gula Darah')}
            {selectField('disability_status', 'Demografi Anak', ['Disabilitas', 'Non Disabilitas'], '— pilih —')}
            {selectField('leprosy_status', 'Penyakit Kusta', ['Tidak Ada', 'Kusta', 'Bukan Kusta', 'Meragukan'], '— pilih —')}
            {selectField('frambusia_status', 'Frambusia / Papiloma (Kutil)', ['Tidak Ada', 'Frambusia', 'Suspek Frambusia'], '— pilih —')}
            {selectField('scabies_status', 'Scabies', ['Tidak Ada', 'Bukan Scabies', 'Meragukan', 'Scabies'], '— pilih —')}
          </div>
        </section>

        {/*4. Skrining Telinga dan Mata */}
        <section className="form-section posyandu-form-section" id="ckg-form-telinga-mata">
          <h2 tabIndex={-1}>4. Skrining Telinga dan Mata</h2>
          <div className="form-grid">
            {selectField('hearing_ability', 'Daya Dengar', ['Sesuai Umur', 'Ada Kemungkinan Penyimpangan'], '— pilih —')}
            {selectField('vision_ability', 'Daya Lihat', ['Baik', 'Kurang'], '— pilih —')}
            {selectField('cerumen_impaction', 'Serumen Impaksi', ['Tidak Ada', 'Ada'], '— pilih —')}
            {selectField('ear_infection', 'Infeksi Telinga', ['Tidak Ada', 'Ada'], '— pilih —')}
            {selectField('eye_condition', 'Kondisi Mata', ['Normal', 'Curiga Kelainan Mata'], '— pilih —')}
          </div>
        </section>

        {/*5. Skrining Gigi */}
        <section className="form-section posyandu-form-section" id="ckg-form-gigi">
          <h2 tabIndex={-1}>5. Skrining Gigi Anak</h2>
          <div className="form-grid">
            <label>Jumlah Gigi Karies
              <input inputMode="numeric" min={0} placeholder="0" value={formData.caries_count ?? ''}
                onChange={(e) => set('caries_count', e.target.value.replace(/\D/g, ''))} />
            </label>
          </div>
        </section>

        {/*6. Skrining TB Anak */}
        <section className="form-section posyandu-form-section" id="ckg-form-tb">
          <h2 tabIndex={-1}>6. Skrining TB Anak</h2>
          <div className="form-grid">
            {selectField('cough_status', 'Pernah / Sedang Batuk', ['Tidak Batuk', 'Ya - > 2 Minggu', 'Ya - < 2 Minggu'], '— pilih —')}
            {adaTidakField('weight_loss_2mo', 'BB Turun / Tidak Naik 2 Bulan Terakhir')}
            {adaTidakField('prolonged_fever', 'Sering Demam Lebih dari 2 Minggu')}
            {adaTidakField('lethargic', 'Lesu, Anak Kurang Aktif Bermain')}
            {adaTidakField('lymph_node_enlargement', 'Pembesaran Kelenjar Getah Bening')}
            {adaTidakField('chest_xray', 'Dilakukan Pemeriksaan Radiologi Toraks')}
          </div>
        </section>

        {/*7. Review dan Simpan */}
        <section className="form-section posyandu-form-section" id="ckg-form-review">
          <h2 tabIndex={-1}>7. Review dan Simpan</h2>
          <div style={{ display: 'grid', gap: '10px', fontSize: '14px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px 14px' }}>
              <div><span style={{ color: 'var(--muted)', fontSize: '12px' }}>Nama Anak</span><div style={{ fontWeight: 600 }}>{formData.full_name || '-'}</div></div>
              <div><span style={{ color: 'var(--muted)', fontSize: '12px' }}>NIK</span><div style={{ fontWeight: 600 }}>{formData.nik || '-'}</div></div>
              <div><span style={{ color: 'var(--muted)', fontSize: '12px' }}>Umur Saat Ukur</span><div style={{ fontWeight: 600 }}>{formAgeText || '-'}</div></div>
              <div><span style={{ color: 'var(--muted)', fontSize: '12px' }}>Posyandu</span><div style={{ fontWeight: 600 }}>{formData.posyandu_id ? posyanduName(String(formData.posyandu_id)) : '-'}</div></div>
              <div><span style={{ color: 'var(--muted)', fontSize: '12px' }}>BB</span><div style={{ fontWeight: 600 }}>{formData.weight_kg !== '' && formData.weight_kg != null ? `${formData.weight_kg} kg` : '-'}</div></div>
              <div><span style={{ color: 'var(--muted)', fontSize: '12px' }}>TB/PB</span><div style={{ fontWeight: 600 }}>{formData.body_length_cm !== '' && formData.body_length_cm != null ? `${formData.body_length_cm} cm` : '-'}</div></div>
            </div>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>
              Kelengkapan pengukuran &amp; skrining: <strong style={{ color: 'var(--accent)' }}>{completeness.pct}%</strong> ({completeness.filled} dari {completeness.total} kolom terisi).
              Kolom kosong dianggap <strong>belum diperiksa</strong>, bukan "Tidak".
            </p>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>
              <strong>Simpan Draft</strong> untuk melanjutkan nanti (data tersimpan dan dapat dibuka lagi dari Riwayat Pengukuran).
              <strong> Submit Final</strong> menyimpan kunjungan final.
            </p>
          </div>
        </section>

        <div className="form-actions posyandu-form-actions">
          <button className="secondary" onClick={() => { setFormOpen(false); setError('') }} type="button">Kembali</button>
          <button className="secondary" disabled={submitting} onClick={() => void saveChildVisit('draft')} type="button">{submitting ? 'Menyimpan…' : 'Simpan Draft'}</button>
          <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan…' : 'Submit Final'}</button>
        </div>
      </form>
    </section>
  }

  // ==================== DAFTAR / DASHBOARD / MASTER / LAPORAN ====================
  const openNewVisitForChild = (child: Record<string, any>) => {
    openChildForm()
    window.setTimeout(() => useExistingChild(child), 60)
  }

  const dashWilayahName = dashKelurahanId ? (kelurahan.find((k) => k.id === dashKelurahanId)?.name ?? '') : ''
  const dashPosyanduOptions = posyanduList.filter((p) =>
    kaderPosyanduVisible(p) && (!dashWilayahName || p.wilayah.toLowerCase() === dashWilayahName.toLowerCase()))
  const dashTemuanCount = dashScreeningRecap.reduce((sum, row) => sum + row.positif, 0)
  const dashBadgeCls = dashFinal.length === 0 ? 'neutral' : (dashTemuanCount > 0 ? 'warn' : 'ok')
  const dashBadgeLabel = dashFinal.length === 0 ? 'BELUM ADA DATA' : (dashTemuanCount > 0 ? 'ADA TEMUAN SKRINING' : 'TERPANTAU BAIK')

  return <section className="master-page">
    <div className="page-heading">
      <div>
        <p className="eyebrow">CKG &amp; POSYANDU</p>
        <h1>Pendataan Anak &amp; Pemeriksaan Kesehatan CKG &amp; POSYANDU</h1>
        <p>Identitas anak, pengukuran pertumbuhan, skrining kesehatan, dan master nama posyandu (Padasuka &amp; Setiamanah).</p>
      </div>
      <div className="page-heading-actions" onKeyDown={(e) => moveFocusWithArrows(e, e.currentTarget)}>
        <div className="page-heading-actions-main">
          <button className="secondary" onClick={exportExcel} type="button" disabled={filteredVisits.length === 0}>Export Excel</button>
          {tab !== 'master' && (
            <>
              <button className="secondary" onClick={downloadCkgAnakImportTemplate} type="button">Download Template</button>
              <button className="secondary" onClick={() => ckgAnakImportRef.current?.click()} type="button" disabled={importing}>Import Excel</button>
            </>
          )}
        </div>
        {tab !== 'master' && (
          <button className="primary" onClick={openChildForm} type="button">+ Kunjungan Baru</button>
        )}
      </div>
      <input ref={ckgAnakImportRef} accept=".xlsx,.xls,.csv" onChange={handleCkgAnakImportFile} style={{ display: 'none' }} type="file" />
    </div>

    <div className="module-tabs">
      <button className={tab === 'dashboard' ? 'active' : ''} onClick={() => setTab('dashboard')} type="button">Dashboard</button>
      <button className={tab === 'daftar' ? 'active' : ''} onClick={() => setTab('daftar')} type="button">Daftar Kunjungan</button>
      {showMasterTab && <button className={tab === 'master' ? 'active' : ''} onClick={() => setTab('master')} type="button">Master Posyandu</button>}
      <button className={tab === 'anak' ? 'active' : ''} onClick={() => setTab('anak')} type="button">Data Anak / Sasaran</button>
      <button className={tab === 'monitoring' ? 'active' : ''} onClick={() => setTab('monitoring')} type="button">Monitoring Posyandu</button>
      <button className={tab === 'laporan' ? 'active' : ''} onClick={() => setTab('laporan')} type="button">Laporan &amp; Rekapitulasi</button>
    </div>

    {error && <div className="error-message">{error}</div>}

    {tab === 'dashboard' && (
      <>
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Tanggal Awal
              <input type="date" value={dashStart} onChange={(e) => setDashStart(e.target.value)} />
            </label>
            <label>Tanggal Akhir
              <input type="date" value={dashEnd} onChange={(e) => setDashEnd(e.target.value)} min={dashStart || undefined} />
            </label>
            <label>Wilayah Posyandu/Kelurahan
              <select value={dashKelurahanId} onChange={(e) => { setDashKelurahanId(e.target.value); setDashRwId(''); setDashRtId(''); setDashPosyanduId('') }}
                disabled={isKader && !!profile?.kelurahanId}>
                <option value="">Semua Kelurahan</option>
                {kaderKelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>RW
              <select value={dashRwId} onChange={(e) => { setDashRwId(e.target.value); setDashRtId('') }}
                disabled={!dashKelurahanId || (isKader && !!profile?.rwId)}>
                <option value="">{dashKelurahanId ? 'Semua RW' : 'Pilih kelurahan dulu'}</option>
                {kaderRw.filter((item) => !dashKelurahanId || item.kelurahanId === dashKelurahanId).map((item) => <option key={item.id} value={item.id}>RW {item.name}</option>)}
              </select>
            </label>
            <label>RT
              <select value={dashRtId} onChange={(e) => setDashRtId(e.target.value)} disabled={!dashRwId}>
                <option value="">{dashRwId ? 'Semua RT' : 'Pilih RW dulu'}</option>
                {kaderRt.filter((item) => !dashRwId || item.rwId === dashRwId).map((item) => <option key={item.id} value={item.id}>RT {item.name}</option>)}
              </select>
            </label>
            <label>Nama Posyandu
              <select value={dashPosyanduId} onChange={(e) => setDashPosyanduId(e.target.value)}>
                <option value="">Semua Posyandu</option>
                {dashPosyanduOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>Kader
              <select value={dashKaderId} onChange={(e) => setDashKaderId(e.target.value)} disabled={isKader}>
                <option value="">Semua Kader</option>
                {kaderList.map((item) => <option key={item.id} value={item.id}>{item.full_name || item.username}</option>)}
              </select>
            </label>
            <div className="filter-summary" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                {dashFinal.length} kunjungan final{dashDraft > 0 ? ` · ${dashDraft} draft` : ''} pada periode terpilih
              </span>
              <button className="secondary" type="button"
                onClick={() => {
                  setDashStart(defaultFilterStart()); setDashEnd(defaultFilterEnd())
                  setDashKelurahanId(isKader ? (profile?.kelurahanId ?? '') : '')
                  setDashRwId(isKader ? (profile?.rwId ?? '') : '')
                  setDashRtId(''); setDashPosyanduId(''); setDashKaderId('')
                }}>
                Reset Filter
              </button>
            </div>
          </div>
        </div>

        <div className="stat-grid">
          <article className="stat-card"><span className="stat-icon teal">🧒</span><div><p>Total Anak Terdaftar</p><strong>{dashAnakIds.size}</strong><small>Anak unik pada filter terpilih</small></div></article>
          <article className="stat-card"><span className="stat-icon green">🆕</span><div><p>Sasaran Baru</p><strong>{dashBaru}</strong><small>Kunjungan sasaran baru</small></div></article>
          <article className="stat-card"><span className="stat-icon blue">♻️</span><div><p>Sasaran Lama</p><strong>{dashLama}</strong><small>Kunjungan sasaran lama</small></div></article>
          <article className="stat-card"><span className="stat-icon gold">📅</span><div><p>Total Kunjungan</p><strong>{dashFinal.length}</strong><small>{dashDraft} draft belum final</small></div></article>
          <article className="stat-card"><span className="stat-icon purple">📏</span><div><p>Anak Diukur</p><strong>{dashDiukur}</strong><small>Memiliki TB/PB atau BB terisi</small></div></article>
          <article className="stat-card"><span className="stat-icon coral">🩺</span><div><p>Anak Menjalani Skrining</p><strong>{dashSkrining}</strong><small>Memiliki hasil skrining terisi</small></div></article>
        </div>

        <div className="dash-grid">
          <article className="insight-card">
            <header>
              <span className="insight-icon">🧒</span>
              <h3>CKG &amp; POSYANDU</h3>
              <em className={`badge ${dashBadgeCls}`}>{dashBadgeLabel}</em>
            </header>
            <strong className="insight-value">{dashLengkap}<small className="insight-unit">% kelengkapan</small></strong>
            <p className="insight-hint">Rata-rata kolom pengukuran &amp; skrining terisi pada kunjungan final periode ini.</p>
            <ul className="insight-list">
              {dashScreeningRecap.map((row) => (
                <li key={row.label}><span>{row.label}</span><b>{row.positif} kunjungan</b></li>
              ))}
            </ul>
          </article>

          <article className="chart-card">
            <header>
              <h3>Tren Kunjungan</h3>
              <span className="chart-total">{dashFinal.length} kunjungan</span>
            </header>
            <p className="chart-hint">Kunjungan final per bulan pada periode terpilih</p>
            <div className="bar-chart">
              {dashMonths.map((month, index) => (
                <div className="bar-col" key={`ckg-month-${month.start}-${index}`} title={`${month.label}: ${month.count} kunjungan`}>
                  <span className="bar-num">{month.count}</span>
                  <div className="bar-track"><div className="bar" style={{ height: `${Math.round((month.count / dashMaxMonth) * 100)}%` }} /></div>
                  <span className="bar-label">{month.label}</span>
                </div>
              ))}
            </div>
          </article>
        </div>
      </>
    )}

    {tab === 'daftar' && (
      <>
        {importErrors.length > 0 && (
          <div className="form-section" style={{ borderColor: '#fecaca', marginBottom: '14px' }}>
            <h2>Import dibatalkan — perbaiki dulu ({importErrors.length} masalah)</h2>
            <ul style={{ margin: '12px 0', paddingLeft: '18px', fontSize: '13px', maxHeight: '240px', overflow: 'auto', display: 'grid', gap: '4px' }}>
              {importErrors.slice(0, 30).map((msg, i) => <li key={i} style={{ color: '#b91c1c' }}>{msg}</li>)}
            </ul>
            {importErrors.length > 30 && <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>…dan {importErrors.length - 30} masalah lainnya.</p>}
            <button className="secondary" onClick={() => setImportErrors([])} type="button">Tutup</button>
          </div>
        )}

        {pendingImport && (
          <div className="form-section" style={{ borderColor: 'var(--line)', marginBottom: '14px' }}>
            <h2>Siap menyimpan {pendingImport.length} kunjungan</h2>
            <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '4px 0' }}>
              Satu baris = satu kunjungan. NIK Anak yang sudah ada di master anak akan memakai data anak lama;
              NIK baru otomatis membuat data anak baru.
            </p>
            {importWarnings.length > 0 && (
              <ul style={{ margin: '8px 0', paddingLeft: '18px', fontSize: '12.5px', color: '#b45309', maxHeight: '160px', overflow: 'auto', display: 'grid', gap: '3px' }}>
                {importWarnings.slice(0, 10).map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
            {importWarnings.length > 10 && <p style={{ fontSize: '12px', color: 'var(--muted)', margin: 0 }}>…dan {importWarnings.length - 10} peringatan lainnya.</p>}
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
              <button className="secondary" onClick={() => { setPendingImport(null); setImportWarnings([]) }} disabled={importing} type="button">Batal</button>
              <button className="primary" onClick={() => void executeCkgAnakImport()} disabled={importing} type="button">
                {importing ? 'Menyimpan…' : `Simpan ${pendingImport.length} Kunjungan`}
              </button>
            </div>
            {importing && <p style={{ fontSize: '13px', color: 'var(--accent)', margin: '8px 0 0', fontWeight: 600 }}>{importProgress}</p>}
          </div>
        )}

        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Wilayah Posyandu/Kelurahan
              <select
                value={filterKelurahanId}
                onChange={(e) => { setFilterKelurahanId(e.target.value); setFilterRwId(''); setFilterRtId(''); setFilterPosyandu('') }}
                disabled={isKader && !!profile?.kelurahanId}
              >
                <option value="">{isKader && profile?.kelurahanId ? 'Kelurahan' : 'Semua Kelurahan'}</option>
                {kaderKelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>RW
              <select
                value={filterRwId}
                onChange={(e) => { setFilterRwId(e.target.value); setFilterRtId('') }}
                disabled={!filterKelurahanId || (isKader && !!profile?.rwId)}
              >
                <option value="">{filterKelurahanId ? 'Semua RW' : 'Pilih kelurahan terlebih dahulu'}</option>
                {filterRwOptions.map((item) => <option key={item.id} value={item.id}>RW {item.name}</option>)}
              </select>
            </label>
            <label>RT
              <select value={filterRtId} onChange={(e) => setFilterRtId(e.target.value)} disabled={!filterKelurahanId}>
                <option value="">{filterKelurahanId ? 'Semua RT' : 'Pilih kelurahan terlebih dahulu'}</option>
                {filterRtOptions.map((item) => <option key={item.id} value={item.id}>RT {item.name}</option>)}
              </select>
            </label>
            <label>Nama Posyandu
              <select value={filterPosyandu} onChange={(e) => setFilterPosyandu(e.target.value)} disabled={!filterKelurahanId}>
                <option value="">{filterKelurahanId ? 'Semua Posyandu' : 'Pilih kelurahan terlebih dahulu'}</option>
                {filterPosyanduOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>Tanggal Awal
              <input type="date" value={filterStart} onChange={(e) => setFilterStart(e.target.value)} />
            </label>
            <label>Tanggal Akhir
              <input type="date" value={filterEnd} onChange={(e) => setFilterEnd(e.target.value)} min={filterStart || undefined} />
            </label>
            <label className="posyandu-filter-search">Pencarian
              <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Cari nama anak, NIK, nama orang tua, posyandu, atau tanggal..." />
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {pageVisits.length > 0 ? `${pageStartIndex + 1}–${pageStartIndex + pageVisits.length} ` : ''}dari {filteredVisits.length} data hasil filter{filteredVisits.length !== visits.length ? ` (total ${visits.length} data)` : ''}{totalPages > 1 ? ` · Halaman ${safePage} dari ${totalPages}` : ''}
                {searchQuery.trim() && <span style={{ color: '#b45309', fontWeight: 700 }}> · pencarian mengabaikan rentang tanggal</span>}
              </span>
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setFilterKelurahanId(isKader ? (profile?.kelurahanId ?? '') : '')
                  setFilterRwId(isKader ? (profile?.rwId ?? '') : '')
                  setFilterRtId('')
                  setFilterPosyandu('')
                  setFilterStart(defaultFilterStart())
                  setFilterEnd(defaultFilterEnd())
                }}
              >
                Reset Filter
              </button>
            </div>
            {totalPages > 1 && (
              <div className="filter-pager" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="secondary" type="button" disabled={safePage <= 1} onClick={() => setTablePage(safePage - 1)}>← Sebelumnya</button>
                <span style={{ color: 'var(--muted)' }}>Halaman {safePage} dari {totalPages} (per halaman {CKG_ANAK_PAGE_SIZE} baris)</span>
                <button className="secondary" type="button" disabled={safePage >= totalPages} onClick={() => setTablePage(safePage + 1)}>Berikutnya →</button>
              </div>
            )}
            {notice && (
              <div
                className={notice.kind === 'warn' ? 'notice notice-warn' : 'notice notice-info'}
                style={{ gridColumn: '1 / -1' }}
                role="status"
              >
                {notice.text}
              </div>
            )}
            <div className="filter-bulk--compact" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', background: selectedVisitIds.length > 0 ? '#eff6ff' : 'transparent', border: selectedVisitIds.length > 0 ? '1px solid #bfdbfe' : '1px dashed var(--line)' }}>
              <span style={{ fontWeight: 600, color: selectedVisitIds.length > 0 ? '#1d4ed8' : 'var(--muted)' }}>
                {selectedVisitIds.length === 0
                  ? `Centang 1 baris untuk Duplicate${canBulkDeleteVisits ? ' (beberapa baris untuk hapus massal)' : ''}`
                  : selectedVisitIds.length === 1
                    ? '1 baris dipilih — siap Duplicate'
                    : `${selectedVisitIds.length} baris dipilih (Duplicate butuh tepat 1)`}
              </span>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button className="secondary" type="button" disabled={bulkDeleting || selectedVisitIds.length === 0} onClick={clearVisitSelection}>Bersihkan Pilihan</button>
                <button className="primary" type="button" onClick={duplicateSelectedVisit}>
                  {`Duplicate (${selectedVisitIds.length})`}
                </button>
                {canBulkDeleteVisits && (
                  <button
                    className="secondary"
                    type="button"
                    disabled={bulkDeleting || selectedVisitIds.length === 0}
                    onClick={() => void deleteSelectedVisits()}
                    style={{ color: '#b91c1c', borderColor: '#fca5a5', fontWeight: 700 }}
                  >
                    {bulkDeleting ? 'Menghapus…' : `Hapus Terpilih (${selectedVisitIds.length})`}
                  </button>
                )}
              </div>
            </div>
            {canBulkDeleteVisits && bulkConfirmOpen && selectedVisitIds.length > 0 && (
              <div style={{ gridColumn: '1 / -1', border: '2px solid #dc2626', background: '#fff', borderRadius: '8px', padding: '14px', display: 'grid', gap: '10px' }}>
                <strong style={{ color: '#b91c1c' }}>Konfirmasi hapus {selectedVisitIds.length} kunjungan</strong>
                <span style={{ fontSize: '13px', color: 'var(--muted)', lineHeight: 1.5 }}>
                  Kunjungan terpilih ikut terhapus dan <strong>tidak bisa dibatalkan</strong>. Data anak (identitas) tidak ikut terhapus.
                  Ketik <strong>HAPUS</strong> (huruf kapital) pada kolom di bawah untuk melanjutkan.
                </span>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    type="text"
                    value={bulkConfirmText}
                    onChange={(e) => setBulkConfirmText(e.target.value)}
                    placeholder="Ketik HAPUS"
                    autoFocus
                    style={{ flex: '1 1 180px', minWidth: '160px', maxWidth: '260px', padding: '10px 12px', border: '1px solid var(--line)', borderRadius: '8px', fontSize: '14px' }}
                  />
                  <button className="secondary" type="button" disabled={bulkDeleting} onClick={() => { setBulkConfirmOpen(false); setBulkConfirmText('') }}>Batal</button>
                  <button
                    className="secondary"
                    type="button"
                    disabled={bulkDeleting || bulkConfirmText.trim().toUpperCase() !== 'HAPUS'}
                    onClick={() => void deleteSelectedVisits()}
                    style={{ color: bulkConfirmText.trim().toUpperCase() === 'HAPUS' ? '#fff' : 'var(--muted)', background: bulkConfirmText.trim().toUpperCase() === 'HAPUS' ? '#dc2626' : '#fff', borderColor: '#dc2626', fontWeight: 700 }}
                  >
                    {bulkDeleting ? 'Menghapus…' : 'Ya, Hapus Sekarang'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="data-table-container">
          <table className="data-table posyandu-results-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}>
                  <input
                    type="checkbox"
                    checked={pageAllSelected}
                    onChange={toggleSelectVisitPage}
                    aria-label="Pilih semua baris di halaman ini"
                  />
                </th>
                <th style={{ width: '50px' }}>No</th>
                <th>Tanggal Ukur</th>
                <th>Nama Anak</th>
                <th>Posyandu</th>
                <th>Lokasi</th>
                <th>BB (kg)</th>
                <th>TB/PB (cm)</th>
                <th>LILA (cm)</th>
                <th>Lingkar Kepala (cm)</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredVisits.length === 0 && (
                <tr><td colSpan={12} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada data yang cocok dengan pencarian/filter yang aktif. Ubah kata kunci atau tanggal, atau klik Reset Filter.</td></tr>
              )}
              {pageVisits.map((item, index) => {
                const child = childrenById.get(item.child_id)
                const kelurahanName = item.kelurahan_id ? kelurahan.find((k) => k.id === item.kelurahan_id)?.name : undefined
                const rwName = item.rw_id ? rw.find((r) => r.id === item.rw_id)?.name : undefined
                const rtName = item.rt_id ? rt.find((r) => r.id === item.rt_id)?.name : undefined
                return (
                  <tr key={item.id}>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={selectedVisitSet.has(item.id)}
                        onChange={() => toggleSelectVisit(item.id)}
                        aria-label={`Pilih kunjungan ${child?.full_name || item.exam_date}`}
                      />
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{pageStartIndex + index + 1}</td>
                    <td>{item.exam_date || '-'}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{child?.full_name || '-'}</div>
                      <small style={{ color: 'var(--muted)', fontSize: '11px' }}>NIK: {child?.nik || '-'}</small>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{posyanduName(item.posyandu_id)}</div>
                      <small style={{ color: 'var(--muted)' }}>{item.wilayah || '-'}</small>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{kelurahanName || '-'}</div>
                      <small style={{ color: 'var(--muted)' }}>
                        {rwName && `RW ${rwName}`} {rtName && `RT ${rtName}`}
                      </small>
                    </td>
                    <td style={{ textAlign: 'center' }}>{dash(item.weight_kg)}</td>
                    <td style={{ textAlign: 'center' }}>{dash(item.body_length_cm)}</td>
                    <td style={{ textAlign: 'center' }}>{dash(item.arm_cm)}</td>
                    <td style={{ textAlign: 'center' }}>{dash(item.head_circ_cm)}</td>
                    <td>{item.status === 'draft' ? <span style={{ color: '#b45309', fontWeight: 700 }}>DRAFT</span> : <span style={{ color: '#15803d', fontWeight: 700 }}>FINAL</span>}</td>
                    <td>
                      <div className="entry-actions">
                        <button className="text-button btn-detail" onClick={() => setViewVisit(item)} type="button">Detail</button>
                        <button className="text-button btn-edit" onClick={() => openEditVisit(item)} type="button">Edit</button>
                        <button className="text-button btn-delete" onClick={() => void deleteVisit(item)} type="button">Hapus</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '16px', flexWrap: 'wrap', borderTop: '1px solid var(--line)' }}>
              <button className="secondary" type="button" disabled={safePage <= 1} onClick={() => { setTablePage(safePage - 1); document.querySelector('.content')?.scrollTo({ top: 0, behavior: 'smooth' }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>← Sebelumnya</button>
              <span style={{ fontSize: '13px', color: 'var(--muted)' }}>Halaman {safePage} dari {totalPages}</span>
              <button className="secondary" type="button" disabled={safePage >= totalPages} onClick={() => { setTablePage(safePage + 1); document.querySelector('.content')?.scrollTo({ top: 0, behavior: 'smooth' }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Berikutnya →</button>
            </div>
          )}
        </div>

        {viewVisit && (() => {
          const item = viewVisit
          const child = childrenById.get(item.child_id)
          const parent = child?.parent_id ? parentsById.get(child.parent_id) : undefined
          const kelurahanName = item.kelurahan_id ? kelurahan.find((k) => k.id === item.kelurahan_id)?.name : undefined
          const rwName = item.rw_id ? rw.find((r) => r.id === item.rw_id)?.name : undefined
          const rtName = item.rt_id ? rt.find((r) => r.id === item.rt_id)?.name : undefined
          const umurText = item.age_years !== null && item.age_years !== undefined && item.age_years !== ''
            ? `${item.age_years} Tahun ${dash(item.age_months)} Bulan ${dash(item.age_days)} Hari`
            : dash(posyanduAgeText(posyanduAgeParts(child?.birth_date ?? '', item.exam_date ?? '')))
          const Field = ({ label, value }: any) => (
            <div><span style={{ color: 'var(--muted)', fontSize: '12px' }}>{label}</span><div style={{ fontWeight: 600, fontSize: '13px' }}>{value}</div></div>
          )
          const Section = ({ title, children: kids }: any) => (
            <div style={{ border: '1px solid var(--line)', borderRadius: '10px', padding: '14px', marginBottom: '12px', background: '#fff' }}>
              <strong style={{ display: 'block', marginBottom: '10px' }}>{title}</strong>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px 14px' }}>{kids}</div>
            </div>
          )
          return (
            <div className="modal-overlay" onClick={() => setViewVisit(null)} role="presentation">
              <div
                className="modal-content"
                onClick={(event) => event.stopPropagation()}
                role="dialog"
                aria-modal="true"
                style={{ maxWidth: '900px', width: '96%', margin: '40px auto', background: 'var(--paper)', borderRadius: '14px', padding: '22px 24px', maxHeight: '86vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start', marginBottom: '14px' }}>
                  <div>
                    <p className="eyebrow" style={{ margin: 0 }}>DETAIL DATA (VIEW ONLY)</p>
                    <h3 style={{ margin: '4px 0 4px' }}>{child?.full_name || '-'} — {item.exam_date || '-'}</h3>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>
                      NIK: <strong>{child?.nik || '-'}</strong> · Sasaran: {dash(item.patient_target)} · Posyandu: {posyanduName(item.posyandu_id)} · Lokasi: {kelurahanName || '-'}{rwName ? ` / RW ${rwName}` : ''}{rtName ? ` / RT ${rtName}` : ''}
                    </p>
                  </div>
                  <button className="secondary" onClick={() => setViewVisit(null)} type="button">Tutup</button>
                </div>

                <Section title="1. Identitas Anak & Orang Tua">
                  <Field label="Tanggal Ukur" value={dash(item.exam_date)} />
                  <Field label="Status" value={item.status === 'draft' ? 'DRAFT' : 'FINAL'} />
                  <Field label="Sasaran" value={dash(item.patient_target)} />
                  <Field label="Nama Anak" value={dash(child?.full_name)} />
                  <Field label="NIK Anak" value={dash(child?.nik)} />
                  <Field label="Tanggal Lahir" value={dash(child?.birth_date)} />
                  <Field label="Umur Saat Ukur" value={umurText} />
                  <Field label="Jenis Kelamin" value={dash(child?.gender)} />
                  <Field label="Anak-ke" value={dash(child?.child_order)} />
                  <Field label="Usia Hamil (minggu)" value={dash(child?.pregnancy_age)} />
                  <Field label="Berat Lahir (kg)" value={dash(child?.birth_weight_kg)} />
                  <Field label="Panjang Lahir (cm)" value={dash(child?.birth_length_cm)} />
                  <Field label="Lingkar Kepala Lahir (cm)" value={dash(child?.birth_head_circ_cm)} />
                  <Field label="Punya KIA" value={dash(child?.kia)} />
                  <Field label="KIA Bayi Kecil" value={dash(child?.kia_small_baby)} />
                  <Field label="IMD" value={dash(child?.imd)} />
                  <Field label="Nama Orang Tua" value={dash(parent?.full_name)} />
                  <Field label="NIK Orang Tua" value={dash(parent?.nik)} />
                  <Field label="No. KK" value={dash(parent?.kk_number)} />
                  <Field label="HP Orang Tua" value={dash(parent?.phone)} />
                  <Field label="Alamat" value={dash(parent?.address)} />
                  <Field label="Posyandu" value={`${posyanduName(item.posyandu_id)} · ${dash(item.wilayah)}`} />
                  <Field label="Wilayah" value={[kelurahanName || '-', rwName ? `RW ${rwName}` : '', rtName ? `RT ${rtName}` : ''].filter(Boolean).join(' · ')} />
                </Section>

                <Section title="2. Pengukuran Pertumbuhan">
                  <Field label="TB / PB (cm)" value={dash(item.body_length_cm)} />
                  <Field label="Cara Ukur" value={dash(item.measuring_method)} />
                  <Field label="BB (kg)" value={dash(item.weight_kg)} />
                  <Field label="Vitamin A" value={dash(item.vitamin_a)} />
                  <Field label="ASI Bulan 1" value={dash(item.asi_month_1)} />
                  <Field label="ASI Bulan 2" value={dash(item.asi_month_2)} />
                  <Field label="ASI Bulan 3" value={dash(item.asi_month_3)} />
                  <Field label="ASI Bulan 4" value={dash(item.asi_month_4)} />
                  <Field label="ASI Bulan 5" value={dash(item.asi_month_5)} />
                  <Field label="ASI Bulan 6" value={dash(item.asi_month_6)} />
                  <Field label="LILA (cm)" value={dash(item.arm_cm)} />
                  <Field label="Lingkar Kepala (cm)" value={dash(item.head_circ_cm)} />
                  <Field label="Kelas Ibu Balita" value={dash(ckgNumText(item.mother_toddler_class))} />
                  <Field label="Punya BPJS" value={dash(ckgNumText(item.has_bpjs))} />
                  <Field label="Air Bersih" value={dash(ckgNumText(item.clean_water))} />
                  <Field label="Jamban Sehat" value={dash(ckgNumText(item.healthy_latrine))} />
                  <Field label="Imunisasi" value={dash(ckgNumText(item.immunization))} />
                  <Field label="Ada yang Merokok" value={dash(ckgNumText(item.household_smoker))} />
                  <Field label="Riwayat Kecacingan" value={dash(ckgNumText(item.deworming_history))} />
                  <Field label="Riwayat Ibu KEK" value={dash(ckgNumText(item.mother_kek_history))} />
                  <Field label="Penyakit Penyerta" value={dash(ckgNumText(item.comorbid))} />
                </Section>

                <Section title="3. Faktor Risiko Gula & Penyakit">
                  <Field label="Riwayat Gula Darah" value={dash(item.blood_sugar_history)} />
                  <Field label="Demografi Anak" value={dash(item.disability_status)} />
                  <Field label="Penyakit Kusta" value={dash(item.leprosy_status)} />
                  <Field label="Frambusia / Papiloma (Kutil)" value={dash(item.frambusia_status)} />
                  <Field label="Scabies" value={dash(item.scabies_status)} />
                </Section>

                <Section title="4. Skrining Telinga dan Mata">
                  <Field label="Daya Dengar" value={dash(item.hearing_ability)} />
                  <Field label="Daya Lihat" value={dash(item.vision_ability)} />
                  <Field label="Serumen Impaksi" value={dash(item.cerumen_impaction)} />
                  <Field label="Infeksi Telinga" value={dash(item.ear_infection)} />
                  <Field label="Kondisi Mata" value={dash(item.eye_condition)} />
                </Section>

                <Section title="5. Skrining Gigi Anak">
                  <Field label="Jumlah Gigi Karies" value={dash(item.caries_count)} />
                </Section>

                <Section title="6. Skrining TB Anak">
                  <Field label="Pernah / Sedang Batuk" value={dash(item.cough_status)} />
                  <Field label="BB Turun / Tidak Naik 2 Bulan Terakhir" value={dash(item.weight_loss_2mo)} />
                  <Field label="Sering Demam Lebih dari 2 Minggu" value={dash(item.prolonged_fever)} />
                  <Field label="Lesu, Anak Kurang Aktif Bermain" value={dash(item.lethargic)} />
                  <Field label="Pembesaran Kelenjar Getah Bening" value={dash(item.lymph_node_enlargement)} />
                  <Field label="Dilakukan Pemeriksaan Radiologi Toraks" value={dash(item.chest_xray)} />
                </Section>
              </div>
            </div>
          )
        })()}
      </>
    )}

    {showMasterTab && tab === 'master' && (
      <>
        <div className="module-header" style={{ marginBottom: '16px' }}>
          <div>
            <h2>Master Nama Posyandu</h2>
            <p>Daftar posyandu per wilayah — dipakai sebagai pilihan pada form kunjungan anak.</p>
          </div>
          {canManageMaster && <button className="primary" onClick={() => openMasterForm()} type="button">+ Tambah Posyandu</button>}
        </div>

        {masterFormOpen && (
          <form className="entry-form compact-form" onSubmit={submitMaster} ref={masterFormRef} style={{ marginBottom: '18px' }}>
            <section className="form-section">
              <h2>{masterEditing ? 'Edit' : 'Tambah'} Posyandu</h2>
              <div className="form-grid">
                <label>Nama Posyandu
                  <input value={masterName} onChange={(e) => setMasterName(e.target.value)} placeholder="Mis. Posyandu Melati" required />
                </label>
                <label>Wilayah
                  <select value={masterWilayah} onChange={(e) => setMasterWilayah(e.target.value)} required>
                    <option value="">Pilih wilayah</option>
                    {POSYANDU_WILAYAH.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label>Nama Kader
                  <KaderSelect
                    kaders={kaderList}
                    value={masterKaderId}
                    onChange={setMasterKaderId}
                    inputId="ckg-anak-master-kader"
                  />
                  <small className="auth-info">Ketik untuk mencari kader, lalu pilih dari saran yang muncul.</small>
                </label>
              </div>
              <div className="form-actions" style={{ marginTop: '16px' }}>
                <button className="secondary" onClick={() => { setMasterFormOpen(false); setMasterEditing(null) }} type="button">Kembali</button>
                <button className="primary" disabled={submitting} type="submit">{submitting ? 'Menyimpan…' : 'Simpan'}</button>
              </div>
            </section>
          </form>
        )}

        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-2 filter-grid--compact">
            <label>Pencarian Bebas
              <input
                type="text"
                value={masterSearch}
                onChange={(e) => setMasterSearch(e.target.value)}
                placeholder="Cari nama posyandu, wilayah, atau nama kader... (langsung menyaring)"
              />
            </label>
            <label>Wilayah
              <select value={masterWilayahFilter} onChange={(e) => setMasterWilayahFilter(e.target.value)}>
                <option value="">Semua Wilayah</option>
                {POSYANDU_WILAYAH.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {filteredPosyanduList.length} dari {posyanduList.length} posyandu
                {masterSearch.trim() && <span style={{ color: '#b45309', fontWeight: 700 }}> · pencarian bebas (langsung menyaring saat mengetik)</span>}
              </span>
              <button
                className="secondary"
                type="button"
                onClick={() => { setMasterSearch(''); setMasterWilayahFilter('') }}
              >
                Reset Pencarian
              </button>
            </div>
          </div>
        </div>

        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr><th style={{ width: '50px' }}>No</th><th>Nama Posyandu</th><th>Wilayah</th><th>Nama Kader</th><th>Jumlah Anak</th>{canManageMaster && <th>Aksi</th>}</tr>
            </thead>
            <tbody>
              {posyanduList.length === 0 && (
                <tr><td colSpan={canManageMaster ? 6 : 5} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Belum ada posyandu. {canManageMaster && 'Klik “+ Tambah Posyandu” untuk menambahkan.'}</td></tr>
              )}
              {posyanduList.length > 0 && filteredPosyanduList.length === 0 && (
                <tr><td colSpan={canManageMaster ? 6 : 5} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada posyandu yang cocok dengan pencarian/filter. Ubah kata kunci, atau klik Reset Pencarian.</td></tr>
              )}
              {filteredPosyanduList.map((item, index) => (
                <tr key={item.id}>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{index + 1}</td>
                  <td style={{ fontWeight: 500 }}>{item.name}</td>
                  <td>{item.wilayah}</td>
                  <td>{item.kader_id ? (kaderList.find((k) => k.id === item.kader_id)?.full_name ?? '-') : '-'}</td>
                  <td>{children_.filter((c) => latestVisitByChild.get(c.id)?.posyandu_id === item.id).length}</td>
                  {canManageMaster && (
                    <td>
                      <div className="entry-actions">
                        <button className="text-button btn-edit" onClick={() => openMasterForm(item)} type="button">Edit</button>
                        <button className="text-button btn-delete" onClick={() => void deleteMaster(item)} type="button">Hapus</button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )}

    {tab === 'anak' && (
      <>
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-2 filter-grid--compact">
            <label>Pencarian Bebas
              <input type="text" value={anakQuery} onChange={(e) => setAnakQuery(e.target.value)}
                placeholder="Cari nama anak, NIK, nama orang tua, atau No. KK... (langsung menyaring)" />
            </label>
            <div className="filter-summary" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>Menampilkan {anakList.length} dari {children_.length} anak</span>
              <button className="secondary" type="button" onClick={() => setAnakQuery('')}>Reset Pencarian</button>
            </div>
          </div>
        </div>
        <div className="data-table-container">
          <table className="data-table">
            <thead><tr><th style={{ width: '50px' }}>No</th><th>Nama Anak</th><th>NIK</th><th>Tanggal Lahir</th><th>Umur</th><th>Jenis Kelamin</th><th>Nama Orang Tua</th><th>No. KK</th><th>Kunjungan Terakhir</th><th>Aksi</th></tr></thead>
            <tbody>
              {anakList.length === 0 && (
                <tr><td colSpan={10} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada data anak yang cocok. Ubah kata kunci atau klik Reset Pencarian.</td></tr>
              )}
              {anakList.map((child, index) => {
                const parent = child.parent_id ? parentsById.get(child.parent_id) : undefined
                const latest = latestVisitByChild.get(child.id)
                return (
                  <tr key={child.id}>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{index + 1}</td>
                    <td><div style={{ fontWeight: 500 }}>{child.full_name || '-'}</div></td>
                    <td>{child.nik || '-'}</td>
                    <td>{child.birth_date || '-'}</td>
                    <td>{umurnya(child)}</td>
                    <td>{dash(child.gender)}</td>
                    <td>{parent?.full_name || '-'}</td>
                    <td>{parent?.kk_number || '-'}</td>
                    <td>{latest ? `${latest.exam_date} · ${posyanduName(latest.posyandu_id)}` : '-'}</td>
                    <td>
                      <div className="entry-actions">
                        <button className="text-button btn-detail" onClick={() => void openChildDetail(child)} type="button">Detail</button>
                        <button className="text-button btn-edit" onClick={() => (latest ? openEditVisit(latest) : openNewVisitForChild(child))} type="button">Edit</button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </>
    )}

    {tab === 'monitoring' && (
      <>
        <p style={{ fontSize: '12.5px', color: 'var(--muted)', margin: '0 0 10px' }}>
          Rekap per posyandu mengikuti filter <strong>Dashboard</strong> (periode &amp; wilayah yang dipilih di tab Dashboard).
        </p>
        <div className="data-table-container">
          <table className="data-table">
            <thead><tr><th style={{ width: '50px' }}>No</th><th>Nama Posyandu</th><th>Wilayah</th><th>Nama Kader</th><th>Anak Unik</th><th>Kunjungan</th><th>Terakhir Diukur</th><th>Draft</th></tr></thead>
            <tbody>
              {recapByPosyandu.length === 0 && (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Belum ada posyandu dalam cakupan Anda.</td></tr>
              )}
              {recapByPosyandu.map((row, index) => (
                <tr key={row.posyandu.id}>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{index + 1}</td>
                  <td style={{ fontWeight: 500 }}>{row.posyandu.name}</td>
                  <td>{row.posyandu.wilayah}</td>
                  <td>{row.kader}</td>
                  <td style={{ textAlign: 'center' }}>{row.anakUnik}</td>
                  <td style={{ textAlign: 'center' }}>{row.kunjungan}</td>
                  <td>{row.terakhir}</td>
                  <td style={{ textAlign: 'center' }}>{row.draft > 0 ? <span style={{ color: '#b45309', fontWeight: 700 }}>{row.draft}</span> : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )}

    {tab === 'laporan' && (
      <>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <button className="secondary" onClick={exportLaporanExcel} type="button" disabled={recapByPosyandu.length === 0}>Export Excel</button>
          <button className="secondary" onClick={exportLaporanDetailExcel} type="button" disabled={dashFinal.length === 0}>Export Detail Excel</button>
          <button className="secondary" onClick={() => window.print()} type="button">Cetak / Simpan PDF</button>
        </div>
        <div className="data-table-container">
          <table className="data-table">
            <thead><tr><th style={{ width: '50px' }}>No</th><th>Posyandu</th><th>Wilayah</th><th>Nama Kader</th><th>Anak Unik</th><th>Kunjungan</th><th>Baru</th><th>Lama</th><th>Diukur</th><th>Skrining</th><th>Draft</th><th>Terakhir</th></tr></thead>
            <tbody>
              {recapByPosyandu.length === 0 && (
                <tr><td colSpan={12} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Belum ada posyandu dalam cakupan Anda.</td></tr>
              )}
              {recapByPosyandu.map((row, index) => (
                <tr key={`lap-${row.posyandu.id}`}>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{index + 1}</td>
                  <td style={{ fontWeight: 500 }}>{row.posyandu.name}</td>
                  <td>{row.posyandu.wilayah}</td>
                  <td>{row.kader}</td>
                  <td style={{ textAlign: 'center' }}>{row.anakUnik}</td>
                  <td style={{ textAlign: 'center' }}>{row.kunjungan}</td>
                  <td style={{ textAlign: 'center' }}>{row.baru}</td>
                  <td style={{ textAlign: 'center' }}>{row.lama}</td>
                  <td style={{ textAlign: 'center' }}>{row.diukur}</td>
                  <td style={{ textAlign: 'center' }}>{row.skrining}</td>
                  <td style={{ textAlign: 'center' }}>{row.draft}</td>
                  <td>{row.terakhir}</td>
                </tr>
              ))}
              {recapByPosyandu.length > 0 && (
                <tr style={{ fontWeight: 700 }}>
                  <td /><td>TOTAL</td><td /><td />
                  <td style={{ textAlign: 'center' }}>{new Set(dashFinal.map((v) => v.child_id)).size}</td>
                  <td style={{ textAlign: 'center' }}>{dashFinal.length}</td>
                  <td style={{ textAlign: 'center' }}>{dashFinal.filter((v) => v.patient_target === 'Baru').length}</td>
                  <td style={{ textAlign: 'center' }}>{dashFinal.filter((v) => v.patient_target === 'Lama').length}</td>
                  <td style={{ textAlign: 'center' }}>{new Set(dashFinal.filter(measured).map((v) => v.child_id)).size}</td>
                  <td style={{ textAlign: 'center' }}>{new Set(dashFinal.filter(screeningFilled).map((v) => v.child_id)).size}</td>
                  <td style={{ textAlign: 'center' }}>{dashVisits.filter((v) => v.status === 'draft').length}</td>
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p style={{ fontSize: '12.5px', color: 'var(--muted)', marginTop: '10px' }}>
          Rekap mengikuti filter Dashboard (periode &amp; wilayah) dan berdasarkan kunjungan final. Cetak / Simpan PDF memakai dialog cetak browser (pilih &quot;Save as PDF&quot;).
        </p>
      </>
    )}

    {detailChild && (() => {
      const child = detailChild
      const parent = child.parent_id ? parentsById.get(child.parent_id) : undefined
      const childVisits = visits.filter((v) => v.child_id === child.id).sort((a, b) => String(b.exam_date ?? '').localeCompare(String(a.exam_date ?? '')))
      const Section = ({ title, children: kids }: any) => (
        <div style={{ border: '1px solid var(--line)', borderRadius: '10px', padding: '14px', marginBottom: '12px', background: '#fff' }}>
          <strong style={{ display: 'block', marginBottom: '10px' }}>{title}</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px 14px' }}>{kids}</div>
        </div>
      )
      const Field = ({ label, value }: any) => (
        <div><span style={{ color: 'var(--muted)', fontSize: '12px' }}>{label}</span><div style={{ fontWeight: 600, fontSize: '13px' }}>{value}</div></div>
      )
      return (
        <div className="modal-overlay" onClick={() => setDetailChild(null)} role="presentation">
          <div className="modal-content" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true"
            style={{ maxWidth: '900px', width: '96%', margin: '40px auto', background: 'var(--paper)', borderRadius: '14px', padding: '22px 24px', maxHeight: '86vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div>
                <p className="eyebrow" style={{ margin: 0 }}>DETAIL DATA (VIEW ONLY)</p>
                <h3 style={{ margin: '4px 0 4px' }}>{child.full_name || '-'} — {ageTextFrom(child.birth_date ?? '', todayIso())}</h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>NIK: <strong>{child.nik || '-'}</strong> · {childVisits.length} kunjungan</p>
              </div>
              <button className="secondary" onClick={() => setDetailChild(null)} type="button">Tutup</button>
            </div>

            <Section title="Identitas Anak">
              <Field label="Nama Anak" value={dash(child.full_name)} />
              <Field label="NIK Anak" value={dash(child.nik)} />
              <Field label="Tanggal Lahir" value={dash(child.birth_date)} />
              <Field label="Umur (hari ini)" value={ageTextFrom(child.birth_date ?? '', todayIso())} />
              <Field label="Jenis Kelamin" value={dash(child.gender)} />
              <Field label="Anak-ke" value={dash(child.child_order)} />
              <Field label="Usia Hamil (minggu)" value={dash(child.pregnancy_age)} />
              <Field label="Berat Lahir (kg)" value={dash(child.birth_weight_kg)} />
              <Field label="Panjang Lahir (cm)" value={dash(child.birth_length_cm)} />
              <Field label="Lingkar Kepala Lahir (cm)" value={dash(child.birth_head_circ_cm)} />
              <Field label="KIA" value={dash(child.kia)} />
              <Field label="KIA Bayi Kecil" value={dash(child.kia_small_baby)} />
              <Field label="IMD" value={dash(child.imd)} />
            </Section>

            <Section title="Orang Tua / Wali">
              <Field label="Nama Orang Tua" value={dash(parent?.full_name)} />
              <Field label="NIK Orang Tua" value={dash(parent?.nik)} />
              <Field label="No. KK" value={dash(parent?.kk_number)} />
              <Field label="HP Orang Tua" value={dash(parent?.phone)} />
              <Field label="Alamat" value={dash(parent?.address)} />
            </Section>

            <Section title={`Riwayat Kunjungan (${childVisits.length})`}>
              {childVisits.length === 0 && <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>Belum ada kunjungan.</p>}
              {childVisits.map((visit) => (
                <div key={visit.id} style={{ borderBottom: '1px dashed #edf2f7', padding: '8px 0', fontSize: '13px' }}>
                  <strong>{visit.exam_date}</strong> · {posyanduName(visit.posyandu_id)} · {visit.status === 'draft' ? <span style={{ color: '#b45309', fontWeight: 700 }}>DRAFT</span> : 'FINAL'}
                  <div style={{ color: 'var(--muted)', fontSize: '12.5px', marginTop: '2px' }}>
                    Umur: {ageTextFrom(child.birth_date ?? '', visit.exam_date ?? '')} · TB/PB: {dash(visit.body_length_cm)} cm · BB: {dash(visit.weight_kg)} kg · Vit A: {dash(visit.vitamin_a)} · Karies: {dash(visit.caries_count)}
                  </div>
                  <button className="text-button btn-edit" onClick={() => { setDetailChild(null); openEditVisit(visit) }} type="button">Edit kunjungan ini</button>
                  <button className="text-button btn-detail" onClick={() => { setDetailChild(null); setViewVisit(visit) }} type="button">Detail kunjungan</button>
                </div>
              ))}
            </Section>

            <Section title="Audit Log">
              {detailAudits.length === 0 && <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>Belum ada catatan audit.</p>}
              {detailAudits.map((row) => (
                <div key={row.id} style={{ fontSize: '12.5px', padding: '3px 0' }}>
                  {dash(row.action)} · {dash(row.entity_type)} · {row.created_at ? new Date(row.created_at).toLocaleString('id-ID') : '-'}
                </div>
              ))}
            </Section>
          </div>
        </div>
      )
    })()}
  </section>
}

// ==================== Modul Pemetaan Data (KK & NIK) ====================
// Menghubungkan data Entry Data, CKG & POSBINDU (dewasa), dan CKG & POSYANDU
// (anak) berdasarkan No. Kartu Keluarga (KK) dan NIK. Modul ini BACA SAJA:
// tidak mengubah data pada modul asal. Relasi dibentuk dengan union-find
// atas token `kk:<nomor>` dan `nik:<nomor>` sehingga:
//   - data dengan KK sama otomatis satu keluarga;
//   - NIK yang sama antar modul/peran otomatis saling terhubung;
//   - anak pada CKG & POSYANDU terhubung ke keluarga melalui data orang tuanya;
//   - peserta CKG & POSBINDU terhubung ke keluarga bila NIK-nya cocok.
type PemetaanFindingSeverity = 'tinggi' | 'sedang' | 'info'

type PemetaanFinding = {
  id: string
  groupKey: string
  kategori: string
  kategoriLabel: string
  severity: PemetaanFindingSeverity
  kk: string
  nik: string
  judul: string
  detail: string
}

type PemetaanGroup = {
  key: string
  kkNumbers: string[]
  niks: string[]
  cards: Record<string, any>[]
  participants: Record<string, any>[]
  exams: Record<string, any>[]
  parents: Record<string, any>[]
  children: Record<string, any>[]
  visits: Record<string, any>[]
  hasEntry: boolean
  hasAdult: boolean
  hasAnak: boolean
  moduleCount: number
  namaUtama: string
  namaList: string[]
  alamatList: string[]
  kelurahanIds: string[]
  wilayahLabels: string[]
  linkMethods: string[]
  narrative: string
  findings: PemetaanFinding[]
}

type PemetaanNikRow = {
  nik: string
  groupKey: string
  kkNumbers: string[]
  namaUtama: string
  namaList: { modul: string; nama: string }[]
  peran: string[]
  hasEntry: boolean
  hasAdult: boolean
  hasAnak: boolean
  entryCards: Record<string, any>[]
  adultParticipants: Record<string, any>[]
  adultExamCount: number
  parents: Record<string, any>[]
  children: Record<string, any>[]
  childVisitCount: number
  findings: PemetaanFinding[]
  ringkasan: string
}

type PemetaanCombo = { key: string; label: string; count: number }

type PemetaanModel = {
  groups: PemetaanGroup[]
  groupsByKey: Map<string, PemetaanGroup>
  nikRows: PemetaanNikRow[]
  findings: PemetaanFinding[]
  entriesById: Map<string, Record<string, any>>
  parentsById: Map<string, Record<string, any>>
  childrenById: Map<string, Record<string, any>>
  posyanduById: Map<string, Record<string, any>>
  officersById: Map<string, Record<string, any>>
  stats: {
    totalGroups: number
    totalKk: number
    totalNik: number
    entryCards: number
    entryRows: number
    participants: number
    exams: number
    parents: number
    children: number
    visits: number
    combos: PemetaanCombo[]
    findingsBySeverity: { tinggi: number; sedang: number; info: number }
    groupsWithFindings: number
    groupsNoKk: number
    participantsLinked: number
  }
}

const PEMETAAN_CATEGORY_LABELS: Record<string, string> = {
  'nik-nama-beda': 'Nama berbeda untuk NIK sama',
  'nik-bio-beda': 'Tanggal lahir / jenis kelamin berbeda',
  'nik-peran-ganda': 'NIK muncul di beberapa peran/modul',
  'nik-multi-kk': 'Satu NIK terhubung ke beberapa No. KK',
  'nik-tidak-valid': 'NIK tidak 16 digit',
  'nik-tanpa-kk': 'NIK belum terhubung No. KK',
  'kk-nama-beda': 'Nama kepala keluarga berbeda untuk KK sama',
  'kk-nik-beda': 'NIK kepala keluarga berbeda untuk KK sama',
  'entry-anak-nik-beda': 'NIK Entry tidak cocok dengan NIK orang tua CKG & POSYANDU',
  'entry-anak-nama-beda': 'Nama Entry berbeda dengan nama orang tua CKG & POSYANDU',
  'kk-tidak-valid': 'No. KK bukan 16 digit',
  'kk-tanpa-nik': 'KK belum memiliki NIK kepala keluarga (Entry Data)',
  'kk-tanpa-nik-anak': 'KK belum memiliki NIK orang tua (CKG & POSYANDU)',
  'ortu-tanpa-kk': 'Orang tua CKG & POSYANDU belum memiliki No. KK',
  'anak-tanpa-ortu': 'Anak belum terkait data orang tua',
  'anak-tanpa-kunjungan': 'Anak belum memiliki kunjungan',
  'wilayah-beda': 'Wilayah berbeda antar modul',
}

const PEMETAAN_PILLAR_LABELS: Record<string, string> = {
  fasilitas_jamban: 'Fasilitas Jamban',
  jamban: 'Jamban',
  ctps: 'CTPS',
  sumber_air: 'Sumber Air',
  sampah: 'Sampah',
  limbah: 'Limbah',
  pkurt: 'PKURT',
}

const mapDigits = (value: unknown): string => String(value ?? '').replace(/\D/g, '')
const mapNorm = (value: unknown): string => String(value ?? '').toLowerCase().replace(/\s+/g, ' ').trim()

function mapAgeText(birthDate: unknown, refDate: unknown): string {
  const parts = posyanduAgeParts(String(birthDate ?? ''), String(refDate ?? ''))
  return parts ? posyanduAgeText(parts) : '-'
}

function pemetaanPageOf<T>(list: T[], page: number, size: number): { items: T[]; safe: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(list.length / size))
  const safe = Math.min(Math.max(1, page), totalPages)
  return { items: list.slice((safe - 1) * size, safe * size), safe, totalPages }
}

function MapChip({ tone, children }: { tone: 'entry' | 'adult' | 'anak' | 'danger' | 'warn' | 'ok' | 'muted'; children: ReactNode }) {
  const palette = {
    entry: { fg: '#1d4ed8', bg: '#eff6ff', bd: '#bfdbfe' },
    adult: { fg: '#0f766e', bg: '#f0fdfa', bd: '#99f6e4' },
    anak: { fg: '#7c3aed', bg: '#f5f3ff', bd: '#ddd6fe' },
    danger: { fg: '#b91c1c', bg: '#fef2f2', bd: '#fecaca' },
    warn: { fg: '#b45309', bg: '#fffbeb', bd: '#fde68a' },
    ok: { fg: '#15803d', bg: '#f0fdf4', bd: '#bbf7d0' },
    muted: { fg: '#475569', bg: '#f8fafc', bd: '#e2e8f0' },
  }[tone]
  return (
    <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, color: palette.fg, background: palette.bg, border: `1px solid ${palette.bd}`, whiteSpace: 'nowrap', lineHeight: 1.5 }}>
      {children}
    </span>
  )
}

function MapSection({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: '10px', padding: '14px', marginBottom: '12px', background: '#fff' }}>
      <strong style={{ display: 'block', marginBottom: '10px' }}>{title}{typeof count === 'number' ? ` (${count})` : ''}</strong>
      {children}
    </div>
  )
}

function MapField({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <span style={{ color: 'var(--muted)', fontSize: '12px' }}>{label}</span>
      <div style={{ fontWeight: 600, fontSize: '13px', wordBreak: 'break-word' }}>{value}</div>
    </div>
  )
}

function MapFields({ children }: { children: ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '8px 14px' }}>{children}</div>
}

const PEMETAAN_DASH = (value: unknown) => (value === null || value === undefined || value === '' ? '-' : String(value))

function PemetaanPage({ kelurahan, rw, rt }: { kelurahan: Region[]; rw: Region[]; rt: Region[] }) {
  const [tab, setTab] = useState<'ringkasan' | 'kk' | 'nik' | 'temuan'>('ringkasan')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [entriesRaw, setEntriesRaw] = useState<Record<string, any>[]>([])
  const [cardsRaw, setCardsRaw] = useState<Record<string, any>[]>([])
  const [participantsRaw, setParticipantsRaw] = useState<Record<string, any>[]>([])
  const [examsRaw, setExamsRaw] = useState<Record<string, any>[]>([])
  const [posyanduRaw, setPosyanduRaw] = useState<Record<string, any>[]>([])
  const [parentsRaw, setParentsRaw] = useState<Record<string, any>[]>([])
  const [childrenRaw, setChildrenRaw] = useState<Record<string, any>[]>([])
  const [visitsRaw, setVisitsRaw] = useState<Record<string, any>[]>([])
  const [officersRaw, setOfficersRaw] = useState<Record<string, any>[]>([])

  // Filter tab Pemetaan KK
  const [kkSearch, setKkSearch] = useState('')
  const [kkKelurahanId, setKkKelurahanId] = useState('')
  const [kkRelation, setKkRelation] = useState('all')
  const [kkPage, setKkPage] = useState(1)

  // Filter tab Pemetaan NIK
  const [nikSearch, setNikSearch] = useState('')
  const [nikModule, setNikModule] = useState('all')
  const [nikPeran, setNikPeran] = useState('all')
  const [nikPage, setNikPage] = useState(1)

  // Filter tab Temuan
  const [temuanSearch, setTemuanSearch] = useState('')
  const [temuanKategori, setTemuanKategori] = useState('all')
  const [temuanSeverity, setTemuanSeverity] = useState('all')
  const [temuanPage, setTemuanPage] = useState(1)

  // Modal detail
  const [viewGroupKey, setViewGroupKey] = useState<string | null>(null)
  const [viewNik, setViewNik] = useState<string | null>(null)
  const [answerState, setAnswerState] = useState<{ cardId: string; loading: boolean; error: string; answers: Map<string, boolean> | null } | null>(null)

  const PAGE_SIZE = 50

  const kelName = (id?: string | null) => kelurahan.find((item) => item.id === id)?.name || '-'
  const rwNameOf = (id?: string | null) => rw.find((item) => item.id === id)?.name || '-'
  const rtNameOf = (id?: string | null) => rt.find((item) => item.id === id)?.name || '-'
  const wilayahText = (kelId?: string | null, rwId?: string | null, rtId?: string | null) => {
    const parts: string[] = []
    if (kelId) parts.push(kelName(kelId))
    if (rwId) parts.push(`RW ${rwNameOf(rwId)}`)
    if (rtId) parts.push(`RT ${rtNameOf(rtId)}`)
    return parts.length ? parts.join(' / ') : '-'
  }

  async function loadAll() {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    setError('')
    try {
      const client = supabase
      const [entryRows, cardRows, participantRows, examRows, posyanduRows, parentRows, childRows, visitRows, officerRes] = await Promise.all([
        fetchAllRows<Record<string, any>>('entries', 'id, entry_number, entry_date, officer_id, created_by, kelurahan_id, rw_id, rt_id'),
        fetchAllRows<Record<string, any>>('family_cards', 'id, entry_id, kk_number, kk_sequence, kepala_keluarga, nik_kepala_keluarga, address, total_jiwa, jiwa_menetap, jamban_count'),
        fetchAllRows<Record<string, any>>('posyandu_participants', '*'),
        fetchAllRows<Record<string, any>>('posyandu_examinations', '*', undefined, { column: 'exam_date', ascending: false }),
        fetchAllRows<Record<string, any>>('posyandu', 'id, name, wilayah, kader_id'),
        fetchAllRows<Record<string, any>>('ckg_parents', '*', undefined, { column: 'full_name', ascending: true }),
        fetchAllRows<Record<string, any>>('ckg_children', '*', undefined, { column: 'full_name', ascending: true }),
        fetchAllRows<Record<string, any>>('ckg_visits', '*', undefined, { column: 'exam_date', ascending: false }),
        (async () => {
          try {
            const res = await client.rpc('pemetaan_officers')
            return res.error ? [] : ((res.data ?? []) as Record<string, any>[])
          } catch {
            return [] as Record<string, any>[]
          }
        })(),
      ])
      setEntriesRaw(entryRows)
      setCardsRaw(cardRows)
      setParticipantsRaw(participantRows)
      setExamsRaw(examRows)
      setPosyanduRaw(posyanduRows)
      setParentsRaw(parentRows)
      setChildrenRaw(childRows)
      setVisitsRaw(visitRows)
      setOfficersRaw(officerRes)
    } catch (err) {
      console.error('Gagal memuat data pemetaan:', err)
      setError(`Gagal memuat data pemetaan: ${err instanceof Error ? err.message : 'koneksi bermasalah'}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadAll() }, [])
  useEffect(() => { setKkPage(1) }, [kkSearch, kkKelurahanId, kkRelation])
  useEffect(() => { setNikPage(1) }, [nikSearch, nikModule, nikPeran])
  useEffect(() => { setTemuanPage(1) }, [temuanSearch, temuanKategori, temuanSeverity])

  const model = useMemo<PemetaanModel>(() => {
    const entriesById = new Map<string, Record<string, any>>()
    entriesRaw.forEach((row) => entriesById.set(row.id, row))
    const participantsById = new Map<string, Record<string, any>>()
    participantsRaw.forEach((row) => participantsById.set(row.id, row))
    const parentsById = new Map<string, Record<string, any>>()
    parentsRaw.forEach((row) => parentsById.set(row.id, row))
    const childrenById = new Map<string, Record<string, any>>()
    childrenRaw.forEach((row) => childrenById.set(row.id, row))
    const posyanduById = new Map<string, Record<string, any>>()
    posyanduRaw.forEach((row) => posyanduById.set(row.id, row))
    const officersById = new Map<string, Record<string, any>>()
    officersRaw.forEach((row) => officersById.set(row.id, row))

    // ---------- Union-Find atas token KK & NIK ----------
    const uf = new Map<string, string>()
    const find = (x: string): string => {
      if (!uf.has(x)) uf.set(x, x)
      let root = x
      while (uf.get(root) !== root) root = uf.get(root) as string
      let cur = x
      while (uf.get(cur) !== root) {
        const next = uf.get(cur) as string
        uf.set(cur, root)
        cur = next
      }
      return root
    }
    const union = (a: string, b: string) => {
      const ra = find(a)
      const rb = find(b)
      if (ra !== rb) uf.set(ra, rb)
    }
    const kkToken = (kk: string) => `kk:${kk}`
    const nikToken = (nik: string) => `nik:${nik}`

    // Phase A: daftarkan token & sambungkan relasi.
    cardsRaw.forEach((card) => {
      const kk = mapDigits(card.kk_number)
      const nik = mapDigits(card.nik_kepala_keluarga)
      if (kk) find(kkToken(kk))
      if (nik) find(nikToken(nik))
      if (kk && nik) union(kkToken(kk), nikToken(nik))
      if (!kk && !nik) find(`card:${card.id}`)
    })
    parentsRaw.forEach((parent) => {
      const kk = mapDigits(parent.kk_number)
      const nik = mapDigits(parent.nik)
      if (kk) find(kkToken(kk))
      if (nik) find(nikToken(nik))
      if (kk && nik) union(kkToken(kk), nikToken(nik))
      if (!kk && !nik) find(`parent:${parent.id}`)
    })
    childrenRaw.forEach((child) => {
      const nik = mapDigits(child.nik)
      if (nik) find(nikToken(nik))
      const parent = child.parent_id ? parentsById.get(child.parent_id) : undefined
      if (parent) {
        const pNik = mapDigits(parent.nik)
        const pKk = mapDigits(parent.kk_number)
        const base = pNik ? nikToken(pNik) : pKk ? kkToken(pKk) : `parent:${parent.id}`
        if (nik) union(base, nikToken(nik))
      } else if (!nik) {
        find(`child:${child.id}`)
      }
    })
    participantsRaw.forEach((participant) => {
      const nik = mapDigits(participant.nik)
      const kk = mapDigits(participant.kk_number)
      if (nik) find(nikToken(nik))
      else find(`participant:${participant.id}`)
      // No. KK peserta menyatukan peserta dengan keluarganya (Entry/ortu).
      if (kk) {
        find(kkToken(kk))
        union(kkToken(kk), nik ? nikToken(nik) : `participant:${participant.id}`)
      }
    })

    // Phase B: kumpulkan record per akar komponen.
    type Acc = {
      kk: Set<string>
      nik: Set<string>
      cards: Record<string, any>[]
      participants: Record<string, any>[]
      exams: Record<string, any>[]
      parents: Record<string, any>[]
      children: Record<string, any>[]
      visits: Record<string, any>[]
    }
    const acc = new Map<string, Acc>()
    const ensureAcc = (root: string): Acc => {
      let item = acc.get(root)
      if (!item) {
        item = { kk: new Set(), nik: new Set(), cards: [], participants: [], exams: [], parents: [], children: [], visits: [] }
        acc.set(root, item)
      }
      return item
    }
    Array.from(uf.keys()).forEach((token) => {
      const root = find(token)
      const item = ensureAcc(root)
      if (token.startsWith('kk:')) item.kk.add(token.slice(3))
      else if (token.startsWith('nik:')) item.nik.add(token.slice(4))
    })
    cardsRaw.forEach((card) => {
      const kk = mapDigits(card.kk_number)
      const nik = mapDigits(card.nik_kepala_keluarga)
      const token = kk ? kkToken(kk) : nik ? nikToken(nik) : `card:${card.id}`
      ensureAcc(find(token)).cards.push(card)
    })
    parentsRaw.forEach((parent) => {
      const kk = mapDigits(parent.kk_number)
      const nik = mapDigits(parent.nik)
      const token = kk ? kkToken(kk) : nik ? nikToken(nik) : `parent:${parent.id}`
      ensureAcc(find(token)).parents.push(parent)
    })
    childrenRaw.forEach((child) => {
      const nik = mapDigits(child.nik)
      const token = nik ? nikToken(nik) : `child:${child.id}`
      ensureAcc(find(token)).children.push(child)
    })
    const participantRoot = new Map<string, string>()
    participantsRaw.forEach((participant) => {
      const nik = mapDigits(participant.nik)
      const kk = mapDigits(participant.kk_number)
      const token = kk ? kkToken(kk) : nik ? nikToken(nik) : `participant:${participant.id}`
      const root = find(token)
      participantRoot.set(participant.id, root)
      ensureAcc(root).participants.push(participant)
    })
    examsRaw.forEach((exam) => {
      const root = participantRoot.get(exam.participant_id)
      if (root) ensureAcc(root).exams.push(exam)
    })
    const childRoot = new Map<string, string>()
    childrenRaw.forEach((child) => {
      const nik = mapDigits(child.nik)
      const root = find(nik ? nikToken(nik) : `child:${child.id}`)
      childRoot.set(child.id, root)
    })
    visitsRaw.forEach((visit) => {
      const root = childRoot.get(visit.child_id)
      if (root) ensureAcc(root).visits.push(visit)
    })

    // ---------- Bangun grup keluarga ----------
    const groups: PemetaanGroup[] = []
    const groupsByKey = new Map<string, PemetaanGroup>()
    const allFindings: PemetaanFinding[] = []
    let findingSeq = 0

    const entryOfCard = (card: Record<string, any>) => entriesById.get(card.entry_id)
    const pushFinding = (
      group: PemetaanGroup,
      kategori: string,
      severity: PemetaanFindingSeverity,
      judul: string,
      detail: string,
      opts?: { kk?: string; nik?: string },
    ) => {
      findingSeq += 1
      const finding: PemetaanFinding = {
        id: `f-${findingSeq}`,
        groupKey: group.key,
        kategori,
        kategoriLabel: PEMETAAN_CATEGORY_LABELS[kategori] ?? kategori,
        severity,
        kk: opts?.kk ?? (group.kkNumbers[0] ?? ''),
        nik: opts?.nik ?? '',
        judul,
        detail,
      }
      group.findings.push(finding)
      allFindings.push(finding)
    }

    acc.forEach((item, root) => {
      const kkNumbers = Array.from(item.kk).sort()
      const niks = Array.from(item.nik).sort()
      const key = kkNumbers.length ? `kk:${kkNumbers[0]}` : niks.length ? `nik:${niks[0]}` : root
      const cards = [...item.cards].sort((a, b) => String(a.kk_number ?? '').localeCompare(String(b.kk_number ?? '')) || String(a.kk_sequence ?? '').localeCompare(String(b.kk_sequence ?? '')))
      const participants = [...item.participants].sort((a, b) => String(a.full_name ?? '').localeCompare(String(b.full_name ?? '')))
      const parents = [...item.parents].sort((a, b) => String(a.full_name ?? '').localeCompare(String(b.full_name ?? '')))
      const children = [...item.children].sort((a, b) => String(a.full_name ?? '').localeCompare(String(b.full_name ?? '')))
      const exams = [...item.exams].sort((a, b) => String(b.exam_date ?? '').localeCompare(String(a.exam_date ?? '')))
      const visits = [...item.visits].sort((a, b) => String(b.exam_date ?? '').localeCompare(String(a.exam_date ?? '')))

      const namaListRaw: string[] = []
      const alamatRaw: string[] = []
      const kelSet = new Set<string>()
      const wilayahSet = new Set<string>()
      const addNama = (v: unknown) => { const s = String(v ?? '').trim(); if (s) namaListRaw.push(s) }
      const addAlamat = (v: unknown) => { const s = String(v ?? '').trim(); if (s) alamatRaw.push(s) }
      cards.forEach((card) => {
        addNama(card.kepala_keluarga)
        addAlamat(card.address)
        const entry = entryOfCard(card)
        if (entry) {
          if (entry.kelurahan_id) kelSet.add(String(entry.kelurahan_id))
          const w = wilayahText(entry.kelurahan_id, entry.rw_id, entry.rt_id)
          if (w !== '-') wilayahSet.add(`Entry: ${w}`)
        }
      })
      participants.forEach((participant) => {
        addNama(participant.full_name)
        addAlamat(participant.address)
        if (participant.kelurahan_id) kelSet.add(String(participant.kelurahan_id))
        const w = wilayahText(participant.kelurahan_id, participant.rw_id, participant.rt_id)
        if (w !== '-') wilayahSet.add(`CKG & POSBINDU: ${w}`)
      })
      parents.forEach((parent) => {
        addNama(parent.full_name)
        addAlamat(parent.address)
      })
      children.forEach((child) => addNama(child.full_name))
      visits.forEach((visit) => {
        if (visit.kelurahan_id) kelSet.add(String(visit.kelurahan_id))
        const w = wilayahText(visit.kelurahan_id, visit.rw_id, visit.rt_id)
        if (w !== '-') wilayahSet.add(`CKG & POSYANDU: ${w}`)
      })

      const namaList = Array.from(new Set(namaListRaw))
      const namaUtama = String(cards[0]?.kepala_keluarga ?? '').trim()
        || String(parents[0]?.full_name ?? '').trim()
        || String(participants[0]?.full_name ?? '').trim()
        || String(children[0]?.full_name ?? '').trim()
        || '-'
      const alamatList = Array.from(new Set(alamatRaw))

      const hasEntry = cards.length > 0
      const hasAdult = participants.length > 0
      const hasAnak = parents.length > 0 || children.length > 0
      const moduleCount = (hasEntry ? 1 : 0) + (hasAdult ? 1 : 0) + (hasAnak ? 1 : 0)

      // Metode keterkaitan langsung yang benar-benar cocok.
      const cardKks = new Set(cards.map((c) => mapDigits(c.kk_number)).filter(Boolean))
      const cardNiks = new Set(cards.map((c) => mapDigits(c.nik_kepala_keluarga)).filter(Boolean))
      const partNiks = new Set(participants.map((p) => mapDigits(p.nik)).filter(Boolean))
      const partKks = new Set(participants.map((p) => mapDigits(p.kk_number)).filter(Boolean))
      const parentKks = new Set(parents.map((p) => mapDigits(p.kk_number)).filter(Boolean))
      const parentNiks = new Set(parents.map((p) => mapDigits(p.nik)).filter(Boolean))
      const childNiks = new Set(children.map((c) => mapDigits(c.nik)).filter(Boolean))
      const anakNiks = new Set<string>([...parentNiks, ...childNiks])
      const intersects = (a: Set<string>, b: Set<string>) => Array.from(a).some((v) => b.has(v))
      const linkMethods: string[] = []
      if (cardKks.size && parentKks.size && intersects(cardKks, parentKks)) linkMethods.push('Entry ↔ CKG & POSYANDU: No. KK sama')
      if (cardNiks.size && anakNiks.size && intersects(cardNiks, anakNiks)) linkMethods.push('Entry ↔ CKG & POSYANDU: NIK sama')
      if (cardKks.size && partKks.size && intersects(cardKks, partKks)) linkMethods.push('Entry ↔ CKG & POSBINDU: No. KK sama')
      if (cardNiks.size && partNiks.size && intersects(cardNiks, partNiks)) linkMethods.push('Entry ↔ CKG & POSBINDU: NIK kepala keluarga sama')
      if (partKks.size && parentKks.size && intersects(partKks, parentKks)) linkMethods.push('CKG & POSBINDU ↔ CKG & POSYANDU: No. KK sama')
      if (partNiks.size && anakNiks.size && intersects(partNiks, anakNiks)) linkMethods.push('CKG & POSBINDU ↔ CKG & POSYANDU: NIK sama')

      const summaryParts: string[] = []
      if (hasEntry) summaryParts.push(`Entry Data: ${cards.length} kartu KK dari ${new Set(cards.map((c) => c.entry_id)).size} entry`)
      if (hasAdult) summaryParts.push(`CKG & POSBINDU: ${participants.length} peserta, ${exams.length} pemeriksaan`)
      if (hasAnak) summaryParts.push(`CKG & POSYANDU: ${parents.length} orang tua, ${children.length} anak, ${visits.length} kunjungan`)
      let narrative = summaryParts.join(' · ')
      if (linkMethods.length) narrative += `. Keterkaitan: ${linkMethods.join('; ')}.`
      else if (moduleCount > 1) narrative += '. Terhubung tidak langsung melalui rangkaian No. KK/NIK antar data.'
      else narrative += '. Data baru berada pada satu modul.'

      const group: PemetaanGroup = {
        key,
        kkNumbers,
        niks,
        cards,
        participants,
        exams,
        parents,
        children,
        visits,
        hasEntry,
        hasAdult,
        hasAnak,
        moduleCount,
        namaUtama,
        namaList,
        alamatList,
        kelurahanIds: Array.from(kelSet),
        wilayahLabels: Array.from(wilayahSet),
        linkMethods,
        narrative,
        findings: [],
      }

      // ---------- Temuan / anomali per NIK ----------
      const addYes = (...args: Parameters<typeof pushFinding>) => pushFinding(...args)
      const kkNikSources = new Map<string, Map<string, Set<string>>>() // nik -> kk -> source
      const recordKkForNik = (nik: string, kk: string, source: string) => {
        if (!nik || !kk) return
        const map = kkNikSources.get(nik) ?? new Map<string, Set<string>>()
        const set = map.get(kk) ?? new Set<string>()
        set.add(source)
        map.set(kk, set)
        kkNikSources.set(nik, map)
      }

      niks.forEach((nik) => {
        const entryCards = cards.filter((c) => mapDigits(c.nik_kepala_keluarga) === nik)
        const adultRows = participants.filter((p) => mapDigits(p.nik) === nik)
        const parentRows = parents.filter((p) => mapDigits(p.nik) === nik)
        const childRows = children.filter((c) => mapDigits(c.nik) === nik)

        const variantNames: { modul: string; nama: string }[] = []
        entryCards.forEach((c) => variantNames.push({ modul: 'Entry Data (Kepala Keluarga)', nama: String(c.kepala_keluarga ?? '').trim() }))
        adultRows.forEach((p) => variantNames.push({ modul: 'CKG & POSBINDU (Peserta)', nama: String(p.full_name ?? '').trim() }))
        parentRows.forEach((p) => variantNames.push({ modul: 'CKG & POSYANDU (Orang Tua)', nama: String(p.full_name ?? '').trim() }))
        childRows.forEach((c) => variantNames.push({ modul: 'CKG & POSYANDU (Anak)', nama: String(c.full_name ?? '').trim() }))
        const distinctNames = Array.from(new Set(variantNames.map((v) => mapNorm(v.nama)).filter(Boolean)))

        if (distinctNames.length > 1) {
          addYes(group, 'nik-nama-beda', 'sedang', `Nama berbeda untuk NIK ${nik}`,
            variantNames.filter((v) => v.nama).map((v) => `${v.modul}: ${v.nama}`).join('; '), { nik })
        }

        if (nik.length !== 16) {
          const modules = Array.from(new Set(variantNames.map((v) => v.modul)))
          addYes(group, 'nik-tidak-valid', 'sedang', `NIK ${nik} bukan 16 digit (${nik.length} digit)`,
            `Ditemukan pada: ${modules.join('; ') || 'data terkait'}`, { nik })
        }

        if (adultRows.length && childRows.length) {
          const adult = adultRows[0]
          const child = childRows[0]
          const diffs: string[] = []
          if (adult.birth_date && child.birth_date && String(adult.birth_date) !== String(child.birth_date)) {
            diffs.push(`Tanggal lahir CKG & POSBINDU ${adult.birth_date} vs CKG & POSYANDU ${child.birth_date}`)
          }
          if (adult.gender && child.gender && String(adult.gender) !== String(child.gender)) {
            diffs.push(`Jenis kelamin CKG & POSBINDU ${adult.gender} vs CKG & POSYANDU ${child.gender}`)
          }
          if (diffs.length) addYes(group, 'nik-bio-beda', 'sedang', `Data biologis berbeda untuk NIK ${nik}`, diffs.join('; '), { nik })
          addYes(group, 'nik-peran-ganda', 'info', `NIK ${nik} tercatat di CKG & POSBINDU (dewasa) dan CKG & POSYANDU (anak)`,
            `Dewasa: ${adult.full_name || '-'} · Anak: ${child.full_name || '-'}`, { nik })
        }
        if (parentRows.length && childRows.length) {
          addYes(group, 'nik-peran-ganda', 'info', `NIK ${nik} tercatat sebagai orang tua sekaligus anak di CKG & POSYANDU`,
            `Orang tua: ${parentRows[0].full_name || '-'} · Anak: ${childRows[0].full_name || '-'}`, { nik })
        }

        entryCards.forEach((c) => recordKkForNik(nik, mapDigits(c.kk_number), 'Entry Data'))
        adultRows.forEach((p) => recordKkForNik(nik, mapDigits(p.kk_number), 'CKG & POSBINDU (peserta)'))
        parentRows.forEach((p) => recordKkForNik(nik, mapDigits(p.kk_number), 'CKG & POSYANDU (orang tua)'))
        childRows.forEach((c) => {
          const parent = c.parent_id ? parentsById.get(c.parent_id) : undefined
          recordKkForNik(nik, mapDigits(parent?.kk_number), 'CKG & POSYANDU (anak)')
        })
        const kkMap = kkNikSources.get(nik)
        if (kkMap && kkMap.size > 1) {
          addYes(group, 'nik-multi-kk', 'tinggi', `NIK ${nik} terhubung ke ${kkMap.size} No. KK berbeda`,
            Array.from(kkMap.entries()).map(([kk, src]) => `KK ${kk} (${Array.from(src).join(', ')})`).join('; '), { nik })
        }
      })

      // ---------- Temuan per KK ----------
      kkNumbers.forEach((kk) => {
        const cardsKk = cards.filter((c) => mapDigits(c.kk_number) === kk)
        const parentsKk = parents.filter((p) => mapDigits(p.kk_number) === kk)
        const entryNames = Array.from(new Set(cardsKk.map((c) => String(c.kepala_keluarga ?? '').trim()).filter(Boolean)))
        const entryNiks = Array.from(new Set(cardsKk.map((c) => mapDigits(c.nik_kepala_keluarga)).filter(Boolean)))
        const parentNames = Array.from(new Set(parentsKk.map((p) => String(p.full_name ?? '').trim()).filter(Boolean)))
        const parentNiks = Array.from(new Set(parentsKk.map((p) => mapDigits(p.nik)).filter(Boolean)))

        if (new Set(entryNames.map(mapNorm)).size > 1) {
          addYes(group, 'kk-nama-beda', 'sedang', `Nama kepala keluarga berbeda untuk KK ${kk}`, `Entry Data: ${entryNames.join('; ')}`, { kk })
        }
        if (entryNiks.length > 1) {
          addYes(group, 'kk-nik-beda', 'sedang', `NIK kepala keluarga berbeda untuk KK ${kk}`, `Entry Data: ${entryNiks.join('; ')}`, { kk })
        }
        if (cardsKk.length && parentsKk.length) {
          if (entryNiks.length && parentNiks.length && !entryNiks.some((n) => parentNiks.includes(n))) {
            addYes(group, 'entry-anak-nik-beda', 'sedang', `NIK kepala keluarga Entry tidak cocok dengan NIK orang tua CKG & POSYANDU (KK ${kk})`,
              `Entry Data: ${entryNiks.join(', ')} · CKG & POSYANDU: ${parentNiks.join(', ')}`, { kk })
          }
          const entryNameNorms = new Set(entryNames.map(mapNorm))
          const parentNameNorms = new Set(parentNames.map(mapNorm))
          if (entryNameNorms.size && parentNameNorms.size && !Array.from(entryNameNorms).some((n) => parentNameNorms.has(n))) {
            addYes(group, 'entry-anak-nama-beda', 'info', `Nama kepala keluarga Entry berbeda dengan nama orang tua CKG & POSYANDU (KK ${kk})`,
              `Entry Data: ${entryNames.join('; ')} · CKG & POSYANDU: ${parentNames.join('; ')}`, { kk })
          }
        }
        if (kk.length !== 16) {
          const sources = new Set<string>()
          cardsKk.forEach(() => sources.add('Entry Data'))
          parentsKk.forEach(() => sources.add('CKG & POSYANDU'))
          addYes(group, 'kk-tidak-valid', 'info', `No. KK ${kk} bukan 16 digit (${kk.length} digit)`, `Ditemukan pada: ${Array.from(sources).join(', ')}`, { kk })
        }
        const cardsNoNik = cardsKk.filter((c) => !mapDigits(c.nik_kepala_keluarga))
        if (cardsNoNik.length) {
          addYes(group, 'kk-tanpa-nik', 'info', `No. KK ${kk} belum memiliki NIK kepala keluarga di Entry Data`,
            `Entry: ${cardsNoNik.map((c) => `#${entryOfCard(c)?.entry_number ?? '-'} (${c.kepala_keluarga || '-'})`).join('; ')}`, { kk })
        }
        const parentsNoNik = parentsKk.filter((p) => !mapDigits(p.nik))
        if (parentsNoNik.length) {
          addYes(group, 'kk-tanpa-nik-anak', 'info', `No. KK ${kk} belum memiliki NIK orang tua di CKG & POSYANDU`,
            `Orang tua: ${parentsNoNik.map((p) => p.full_name || '-').join('; ')}`, { kk })
        }
      })

      // Orang tua tanpa No. KK
      parents.forEach((parent) => {
        if (mapDigits(parent.kk_number)) return
        addYes(group, 'ortu-tanpa-kk', 'info', `Orang tua CKG & POSYANDU belum memiliki No. KK: ${parent.full_name || '-'}`,
          `NIK: ${parent.nik || '-'} · KK: kosong`, { nik: mapDigits(parent.nik) })
      })

      // Anak tanpa orang tua / tanpa kunjungan
      children.forEach((child) => {
        const parent = child.parent_id ? parentsById.get(child.parent_id) : undefined
        if (!parent) {
          addYes(group, 'anak-tanpa-ortu', 'info', `Anak ${child.full_name || '-'} belum terkait data orang tua`,
            `NIK anak: ${child.nik || '-'} · No. KK tidak diketahui`, { nik: mapDigits(child.nik) })
        }
        if (!visits.some((v) => v.child_id === child.id)) {
          addYes(group, 'anak-tanpa-kunjungan', 'info', `Anak ${child.full_name || '-'} belum memiliki kunjungan`,
            `NIK: ${child.nik || '-'} · No. KK: ${parent?.kk_number || '-'}`, { nik: mapDigits(child.nik) })
        }
      })

      // Peserta CKG & POSBINDU belum terhubung KK
      if (participants.length && kkNumbers.length === 0) {
        addYes(group, 'nik-tanpa-kk', 'info', `Peserta CKG & POSBINDU belum terhubung ke No. KK (${participants.length} peserta)`,
          participants.map((p) => `${p.full_name || '-'} (${p.nik || '-'})`).join('; '))
      }

      // Wilayah berbeda antar modul
      if (group.kelurahanIds.length > 1) {
        addYes(group, 'wilayah-beda', 'sedang', 'Wilayah (kelurahan) berbeda antar modul',
          Array.from(wilayahSet).join(' | '))
      }

      groups.push(group)
      groupsByKey.set(key, group)
    })

    // ---------- Baris pemetaan per NIK ----------
    const nikRows: PemetaanNikRow[] = []
    groups.forEach((group) => {
      group.niks.forEach((nik) => {
        const entryCards = group.cards.filter((c) => mapDigits(c.nik_kepala_keluarga) === nik)
        const adultParticipants = group.participants.filter((p) => mapDigits(p.nik) === nik)
        const parentRows = group.parents.filter((p) => mapDigits(p.nik) === nik)
        const childRows = group.children.filter((c) => mapDigits(c.nik) === nik)
        const peran: string[] = []
        if (entryCards.length) peran.push('Kepala Keluarga (Entry Data)')
        if (adultParticipants.length) peran.push('Peserta CKG & POSBINDU')
        if (parentRows.length) peran.push('Orang Tua (CKG & POSYANDU)')
        if (childRows.length) peran.push('Anak (CKG & POSYANDU)')
        const namaList: { modul: string; nama: string }[] = []
        entryCards.forEach((c) => namaList.push({ modul: 'Entry Data', nama: String(c.kepala_keluarga ?? '').trim() }))
        adultParticipants.forEach((p) => namaList.push({ modul: 'CKG & POSBINDU', nama: String(p.full_name ?? '').trim() }))
        parentRows.forEach((p) => namaList.push({ modul: 'CKG & POSYANDU (Ortu)', nama: String(p.full_name ?? '').trim() }))
        childRows.forEach((c) => namaList.push({ modul: 'CKG & POSYANDU (Anak)', nama: String(c.full_name ?? '').trim() }))
        const namaUtama = namaList.find((n) => n.nama)?.nama || '-'
        const participantIds = new Set(adultParticipants.map((p) => p.id))
        const childIds = new Set(childRows.map((c) => c.id))
        const adultExamCount = group.exams.filter((ex) => participantIds.has(ex.participant_id)).length
        const childVisitCount = group.visits.filter((v) => childIds.has(v.child_id)).length
        const findings = group.findings.filter((f) => f.nik === nik)
        const ringkasanParts: string[] = []
        if (entryCards.length) ringkasanParts.push(`Kepala Keluarga di ${entryCards.length} kartu Entry`)
        if (adultParticipants.length) ringkasanParts.push(`Peserta CKG & POSBINDU (${adultExamCount} pemeriksaan)`)
        if (parentRows.length) ringkasanParts.push(`Orang tua CKG & POSYANDU (${group.children.filter((c) => c.parent_id && parentRows.some((p) => p.id === c.parent_id)).length} anak)`)
        if (childRows.length) ringkasanParts.push(`Anak CKG & POSYANDU (${childVisitCount} kunjungan)`)
        if (group.kkNumbers.length) ringkasanParts.push(`No. KK: ${group.kkNumbers.join(', ')}`)
        else ringkasanParts.push('Belum terhubung ke No. KK')
        nikRows.push({
          nik,
          groupKey: group.key,
          kkNumbers: group.kkNumbers,
          namaUtama,
          namaList: namaList.filter((n) => n.nama),
          peran,
          hasEntry: entryCards.length > 0,
          hasAdult: adultParticipants.length > 0,
          hasAnak: parentRows.length > 0 || childRows.length > 0,
          entryCards,
          adultParticipants,
          adultExamCount,
          parents: parentRows,
          children: childRows,
          childVisitCount,
          findings,
          ringkasan: ringkasanParts.join(' · '),
        })
      })
    })
    nikRows.sort((a, b) => a.nik.localeCompare(b.nik))

    // ---------- Statistik ringkasan ----------
    const allKk = new Set<string>()
    const allNik = new Set<string>()
    const comboCounts = new Map<string, number>()
    let participantsLinked = 0
    groups.forEach((group) => {
      group.kkNumbers.forEach((kk) => allKk.add(kk))
      group.niks.forEach((nik) => allNik.add(nik))
      if (group.kkNumbers.length > 0) participantsLinked += group.participants.length
      const code = `${group.hasEntry ? 'E' : ''}${group.hasAdult ? 'D' : ''}${group.hasAnak ? 'A' : ''}`
      comboCounts.set(code, (comboCounts.get(code) ?? 0) + 1)
    })
    const comboDefs: { code: string; label: string }[] = [
      { code: 'E', label: 'Hanya Entry Data' },
      { code: 'D', label: 'Hanya CKG & POSBINDU' },
      { code: 'A', label: 'Hanya CKG & POSYANDU' },
      { code: 'ED', label: 'Entry Data + CKG & POSBINDU' },
      { code: 'EA', label: 'Entry Data + CKG & POSYANDU' },
      { code: 'DA', label: 'CKG & POSBINDU + CKG & POSYANDU' },
      { code: 'EDA', label: 'Ketiga modul (Entry + CKG & POSBINDU + CKG & POSYANDU)' },
    ]
    const combos: PemetaanCombo[] = comboDefs.map((def) => ({ key: def.code, label: def.label, count: comboCounts.get(def.code) ?? 0 }))
    const findingsBySeverity = { tinggi: 0, sedang: 0, info: 0 }
    allFindings.forEach((finding) => { findingsBySeverity[finding.severity] += 1 })
    const groupsWithFindings = groups.filter((g) => g.findings.length > 0).length
    const groupsNoKk = groups.filter((g) => g.kkNumbers.length === 0).length

    return {
      groups,
      groupsByKey,
      nikRows,
      findings: allFindings,
      entriesById,
      parentsById,
      childrenById,
      posyanduById,
      officersById,
      stats: {
        totalGroups: groups.length,
        totalKk: allKk.size,
        totalNik: allNik.size,
        entryCards: cardsRaw.length,
        entryRows: entriesRaw.length,
        participants: participantsRaw.length,
        exams: examsRaw.length,
        parents: parentsRaw.length,
        children: childrenRaw.length,
        visits: visitsRaw.length,
        combos,
        findingsBySeverity,
        groupsWithFindings,
        groupsNoKk,
        participantsLinked,
      },
    }
  }, [entriesRaw, cardsRaw, participantsRaw, examsRaw, posyanduRaw, parentsRaw, childrenRaw, visitsRaw, officersRaw, kelurahan, rw, rt])

  // ---------- Filter daftar ----------
  const filteredGroups = useMemo(() => {
    const kw = kkSearch.trim().toLowerCase()
    return model.groups.filter((g) => {
      if (kkKelurahanId && !g.kelurahanIds.includes(kkKelurahanId)) return false
      if (kkRelation === 'cross' && g.moduleCount < 2) return false
      if (kkRelation === 'all3' && g.moduleCount < 3) return false
      if (kkRelation === 'entry' && !g.hasEntry) return false
      if (kkRelation === 'adult' && !g.hasAdult) return false
      if (kkRelation === 'anak' && !g.hasAnak) return false
      if (kkRelation === 'entry-adult' && !(g.hasEntry && g.hasAdult)) return false
      if (kkRelation === 'entry-anak' && !(g.hasEntry && g.hasAnak)) return false
      if (kkRelation === 'adult-anak' && !(g.hasAdult && g.hasAnak)) return false
      if (kkRelation === 'unlinked' && g.kkNumbers.length > 0) return false
      if (!kw) return true
      const hay = [...g.kkNumbers, ...g.niks, ...g.namaList, ...g.alamatList, ...g.linkMethods, ...g.wilayahLabels, ...g.findings.map((f) => `${f.judul} ${f.detail}`)].join(' ').toLowerCase()
      return hay.includes(kw)
    })
  }, [model.groups, kkSearch, kkKelurahanId, kkRelation])

  const filteredNikRows = useMemo(() => {
    const kw = nikSearch.trim().toLowerCase()
    return model.nikRows.filter((row) => {
      const moduleCount = (row.hasEntry ? 1 : 0) + (row.hasAdult ? 1 : 0) + (row.hasAnak ? 1 : 0)
      if (nikModule === 'cross' && moduleCount < 2) return false
      if (nikModule === 'all3' && moduleCount < 3) return false
      if (nikModule === 'entry' && !row.hasEntry) return false
      if (nikModule === 'adult' && !row.hasAdult) return false
      if (nikModule === 'anak' && !row.hasAnak) return false
      if (nikModule === 'nokk' && row.kkNumbers.length > 0) return false
      if (nikPeran === 'kepala' && !row.entryCards.length) return false
      if (nikPeran === 'adult' && !row.adultParticipants.length) return false
      if (nikPeran === 'ortu' && !row.parents.length) return false
      if (nikPeran === 'anak' && !row.children.length) return false
      if (!kw) return true
      const hay = [row.nik, ...row.kkNumbers, ...row.namaList.map((n) => n.nama), row.ringkasan].join(' ').toLowerCase()
      return hay.includes(kw)
    })
  }, [model.nikRows, nikSearch, nikModule, nikPeran])

  const filteredFindings = useMemo(() => {
    const kw = temuanSearch.trim().toLowerCase()
    return model.findings.filter((finding) => {
      if (temuanKategori !== 'all' && finding.kategori !== temuanKategori) return false
      if (temuanSeverity !== 'all' && finding.severity !== temuanSeverity) return false
      if (!kw) return true
      const group = model.groupsByKey.get(finding.groupKey)
      const hay = [finding.judul, finding.detail, finding.kk, finding.nik, finding.kategoriLabel, group?.namaUtama ?? '', ...(group?.kkNumbers ?? [])].join(' ').toLowerCase()
      return hay.includes(kw)
    })
  }, [model.findings, model.groupsByKey, temuanSearch, temuanKategori, temuanSeverity])

  const kkPaged = pemetaanPageOf(filteredGroups, kkPage, PAGE_SIZE)
  const nikPaged = pemetaanPageOf(filteredNikRows, nikPage, PAGE_SIZE)
  const temuanPaged = pemetaanPageOf(filteredFindings, temuanPage, PAGE_SIZE)

  // ---------- Detail jawaban kuesioner Entry (dimuat saat diminta) ----------
  async function loadCardAnswers(cardId: string) {
    if (!supabase) return
    setAnswerState({ cardId, loading: true, error: '', answers: null })
    try {
      let all: Record<string, any>[] = []
      for (let from = 0; ; from += 1000) {
        const { data, error: rpcError } = await supabase.rpc('export_questionnaire_responses', { p_card_ids: [cardId] }).range(from, from + 999)
        if (rpcError) throw rpcError
        const chunk = (data ?? []) as Record<string, any>[]
        all = all.concat(chunk)
        if (chunk.length < 1000) break
      }
      const answers = new Map<string, boolean>()
      all.forEach((row) => answers.set(String(row.question_code), row.answer === true))
      setAnswerState({ cardId, loading: false, error: '', answers })
    } catch (err) {
      setAnswerState({ cardId, loading: false, error: err instanceof Error ? err.message : 'gagal memuat jawaban', answers: null })
    }
  }

  function openGroupDetail(key: string) {
    setViewNik(null)
    setAnswerState(null)
    setViewGroupKey(key)
  }

  function openNikDetail(nik: string) {
    setViewGroupKey(null)
    setAnswerState(null)
    setViewNik(nik)
  }

  // ---------- Export Excel (mengikuti filter tab aktif + detail lengkap) ----------
  function exportPemetaanExcel() {
    let groupList: PemetaanGroup[] = model.groups
    let nikList: PemetaanNikRow[] = model.nikRows
    let findingList: PemetaanFinding[] = model.findings
    if (tab === 'kk') {
      groupList = filteredGroups
      const keys = new Set(groupList.map((g) => g.key))
      nikList = model.nikRows.filter((n) => keys.has(n.groupKey))
      findingList = model.findings.filter((f) => keys.has(f.groupKey))
    } else if (tab === 'nik') {
      nikList = filteredNikRows
      const keys = new Set(nikList.map((n) => n.groupKey))
      groupList = model.groups.filter((g) => keys.has(g.key))
      findingList = model.findings.filter((f) => keys.has(f.groupKey))
    } else if (tab === 'temuan') {
      findingList = filteredFindings
      const keys = new Set(findingList.map((f) => f.groupKey))
      groupList = model.groups.filter((g) => keys.has(g.key))
      nikList = model.nikRows.filter((n) => keys.has(n.groupKey))
    }
    if (groupList.length === 0 && nikList.length === 0 && findingList.length === 0) {
      window.alert('Tidak ada data pemetaan untuk diexport pada filter yang aktif.')
      return
    }
    const wb = XLSX.utils.book_new()
    const addSheet = (name: string, header: string[], rows: (string | number)[][]) => {
      const ws = XLSX.utils.aoa_to_sheet([header, ...rows])
      ws['!cols'] = header.map((h, i) => ({ wch: i === header.length - 1 ? 42 : Math.min(32, Math.max(14, h.length + 2)) }))
      XLSX.utils.book_append_sheet(wb, ws, name)
    }
    const text = (obj: Record<string, any> | undefined, key: string) => {
      const value = obj?.[key]
      if (value === null || value === undefined) return ''
      // Kolom multi pilihan (mis. Riwayat PTM JSONB array) digabung dengan koma.
      return Array.isArray(value) ? value.join(', ') : value
    }
    // Jawaban Ya/Tidak pada CKG & POSYANDU disimpan sebagai angka (1 = Ya, 2 = Tidak).
    const numText = (obj: Record<string, any> | undefined, key: string) => (obj ? ckgNumText(obj[key]) : '')
    const recordText = (v: unknown) => (v === null || v === undefined ? '' : String(v))

    // 1. Ringkasan Pemetaan KK
    addSheet('Pemetaan KK', [
      'No', 'No. KK', 'Nama Utama', 'Semua NIK', 'Semua Nama', 'Wilayah', 'Modul Terkait', 'Jumlah Modul',
      'Entry: Kartu KK', 'Entry: Jumlah Entry', 'Entry: NIK Kepala', 'CKG & POSBINDU: Peserta', 'CKG & POSBINDU: Pemeriksaan',
      'CKG & POSYANDU: Orang Tua', 'CKG & POSYANDU: Anak', 'CKG & POSYANDU: Kunjungan',
      'Metode Keterkaitan', 'Jumlah Temuan', 'Keterangan Keterkaitan',
    ], groupList.map((g, i) => [
      i + 1,
      g.kkNumbers.join(', '),
      g.namaUtama,
      g.niks.join(', '),
      g.namaList.join('; '),
      g.wilayahLabels.join(' | '),
      [g.hasEntry ? 'Entry Data' : '', g.hasAdult ? 'CKG & POSBINDU' : '', g.hasAnak ? 'CKG & POSYANDU' : ''].filter(Boolean).join(', '),
      g.moduleCount,
      g.cards.length,
      new Set(g.cards.map((c) => c.entry_id)).size,
      Array.from(new Set(g.cards.map((c) => mapDigits(c.nik_kepala_keluarga)).filter(Boolean))).join(', '),
      g.participants.length,
      g.exams.length,
      g.parents.length,
      g.children.length,
      g.visits.length,
      g.linkMethods.join('; '),
      g.findings.length,
      g.narrative,
    ]))

    // 2. Pemetaan NIK
    addSheet('Pemetaan NIK', [
      'No', 'NIK', 'Nama Utama', 'No. KK', 'Peran / Modul', 'Entry Data (Kartu KK)', 'CKG & POSBINDU (Pemeriksaan)',
      'CKG & POSYANDU (Kunjungan Anak)', 'Jumlah Temuan', 'Ringkasan',
    ], nikList.map((row, i) => [
      i + 1,
      row.nik,
      row.namaUtama,
      row.kkNumbers.join(', '),
      row.peran.join('; '),
      row.entryCards.length,
      row.adultExamCount,
      row.childVisitCount,
      row.findings.length,
      row.ringkasan,
    ]))

    // 3. Detail Entry Data
    const entryRows: (string | number)[][] = []
    groupList.forEach((g) => {
      g.cards.forEach((card) => {
        const entry = model.entriesById.get(card.entry_id)
        const officer = entry ? model.officersById.get(entry.officer_id) : undefined
        entryRows.push([
          entryRows.length + 1,
          card.kk_number ?? '',
          card.kepala_keluarga ?? '',
          card.nik_kepala_keluarga ?? '',
          card.address ?? '',
          card.total_jiwa ?? '',
          card.jiwa_menetap ?? '',
          card.jamban_count ?? '',
          entry?.entry_number ?? '',
          entry?.entry_date ?? '',
          officer?.full_name ?? officer?.username ?? entry?.officer_id ?? '',
          entry?.kelurahan_id ? kelName(entry.kelurahan_id) : '',
          entry?.rw_id ? rwNameOf(entry.rw_id) : '',
          entry?.rt_id ? rtNameOf(entry.rt_id) : '',
          g.kkNumbers.join(', '),
        ])
      })
    })
    addSheet('Detail Entry Data', [
      'No', 'Kelompok KK Terkait', 'No. KK', 'Kepala Keluarga', 'NIK Kepala Keluarga', 'Alamat', 'Total Jiwa', 'Jiwa Menetap', 'Total Jamban',
      'No. Entry', 'Tanggal Entry', 'Petugas Entry', 'Kelurahan', 'RW', 'RT',
    ], entryRows.map((row) => {
      // susun ulang agar urutan kolom sesuai header (kelompok di kolom ke-2)
      const [no, kk, kepala, nik, alamat, total, menetap, jamban, entryNo, entryDate, officer, kel, rwN, rtN, groupKey] = row
      return [no, groupKey, kk, kepala, nik, alamat, total, menetap, jamban, entryNo, entryDate, officer, kel, rwN, rtN]
    }))

    // 4. Detail CKG & POSBINDU
    const adultHeader = [
      'No', 'Tanggal Pemeriksaan', 'Nama Peserta', 'No. KK', 'NIK', 'Tanggal Lahir', 'Umur', 'Jenis Kelamin', 'Pendidikan', 'Pekerjaan',
      'Golongan Darah', 'No. Telp', 'Alamat', 'Kelurahan', 'RW', 'RT', 'Posyandu', 'Wilayah', 'Sasaran Pasien',
      'BB (kg)', 'TB (cm)', 'LP (cm)', 'LiLA (cm)', 'Sistolik', 'Diastolik', 'Jenis Gula Darah', 'Keterangan Gula Darah', 'Hasil Gula Darah', 'Kolesterol', 'Asam Urat',
      'Status Kawin', 'Sedang Hamil', 'Rencana Hamil', 'Menggunakan KB', 'Keterangan KB',
      'Riwayat Merokok', 'Batang/Hari', 'Jenis Rokok', 'Perokok di Rumah', 'Lokasi Merokok',
      'Riwayat Batuk', 'Kolesterol Tinggi', 'Kusta', 'Ket. Kusta', 'Penyakit Kulit', 'Ket. Kulit', 'TB Baru', 'Ket. TB', 'Riwayat PTM Keluarga', 'Riwayat PTM Diri',
      'Aktivitas Fisik', 'Hari Aktivitas', 'Berjalan Kaki', 'Kali Jalan/Minggu', 'Olahraga', 'Hari Olahraga',
      'Karies Gigi', 'Jumlah Karies', 'Gigi Hilang/Dicabut', 'Jumlah Gigi Hilang', 'Gigi Goyang', 'Jumlah Gigi Goyang',
      'Gula Berlebih', 'Garam Berlebih', 'Lemak Berlebih', 'Kurang Buah Sayur', 'Konsumsi Alkohol',
      'Menggunakan Kacamata', 'Jenis Kacamata', 'Ukuran Kacamata', 'Pendengaran Kiri', 'Pendengaran Kanan', 'Edukasi',
      'Tingkat Kemandirian', 'Hasil Skrining Sekilas',
    ]
    const adultRows: (string | number)[][] = []
    groupList.forEach((g) => {
      g.participants.forEach((participant) => {
        const pExams = g.exams.filter((ex) => ex.participant_id === participant.id)
        const examList = pExams.length ? pExams : [null]
        examList.forEach((exam) => {
          const ex = exam ?? {}
          const activity = Array.isArray(ex.physical_activities) ? ex.physical_activities[0] : null
          adultRows.push([
            adultRows.length + 1,
            recordText(exam ? ex.exam_date : ''),
            participant.full_name ?? '',
            participant.kk_number ?? '',
            participant.nik ?? '',
            participant.birth_date ?? '',
            exam ? mapAgeText(participant.birth_date, ex.exam_date) : mapAgeText(participant.birth_date, new Date().toISOString().slice(0, 10)),
            participant.gender ?? '',
            participant.education_level ?? '',
            participant.occupation ?? '',
            participant.blood_type ?? '',
            participant.phone ?? '',
            ex.address ?? participant.address ?? '',
            participant.kelurahan_id ? kelName(participant.kelurahan_id) : '',
            participant.rw_id ? rwNameOf(participant.rw_id) : '',
            participant.rt_id ? rtNameOf(participant.rt_id) : '',
            model.posyanduById.get(participant.posyandu_id)?.name ?? '',
            participant.wilayah ?? '',
            text(ex, 'patient_target'),
            text(ex, 'weight_kg'), text(ex, 'height_cm'), text(ex, 'waist_cm'), text(ex, 'arm_cm'),
            text(ex, 'bp_sistolik'), text(ex, 'bp_diastolik'), text(ex, 'blood_sugar_type'), text(ex, 'blood_sugar_note'), text(ex, 'blood_sugar_result'),
            text(ex, 'cholesterol'), text(ex, 'uric_acid'), text(ex, 'marital_status'), text(ex, 'is_pregnant'), text(ex, 'pregnancy_plan'),
            text(ex, 'kb_usage'), text(ex, 'kb_note'), text(ex, 'smoking_status'), text(ex, 'cigarettes_per_day'), text(ex, 'cigarette_type'),
            text(ex, 'household_smoker'), text(ex, 'smoking_location'), text(ex, 'cough_history'), text(ex, 'high_cholesterol'),
            text(ex, 'leprosy'), text(ex, 'leprosy_note'), text(ex, 'skin_disease'), text(ex, 'skin_disease_note'), text(ex, 'new_tb'), text(ex, 'new_tb_note'),
            text(ex, 'ptm_family_history'), text(ex, 'ptm_self_history'),
            activity?.status ?? '', activity?.days ?? '', text(ex, 'walking'), text(ex, 'walking_freq'), text(ex, 'exercise'), text(ex, 'exercise_days'),
            text(ex, 'dental_caries'), text(ex, 'caries_count'), text(ex, 'missing_teeth'), text(ex, 'missing_count'), text(ex, 'loose_teeth'), text(ex, 'loose_count'),
            text(ex, 'excess_sugar'), text(ex, 'excess_salt'), text(ex, 'excess_fat'), text(ex, 'low_fruit_veg'), text(ex, 'alcohol_consumption'),
            text(ex, 'uses_glasses'), text(ex, 'glasses_type'), text(ex, 'glasses_power'), text(ex, 'hearing_left'), text(ex, 'hearing_right'), text(ex, 'education_given'),
            text(ex, 'independence_level'), text(ex, 'elderly_screening_result'),
          ])
        })
      })
    })
    addSheet('Detail CKG POSBINDU', adultHeader, adultRows)

    // 5. Detail CKG & POSYANDU
    const anakHeader = [
      'No', 'Tanggal Ukur', 'Status', 'Sasaran', 'Kelurahan', 'RW', 'RT', 'Nama Posyandu',
      'Nama Anak', 'NIK Anak', 'Tanggal Lahir', 'Umur', 'Jenis Kelamin', 'Anak-ke', 'Usia Hamil (minggu)',
      'Berat Lahir (kg)', 'Panjang Lahir (cm)', 'Lingkar Kepala Lahir (cm)', 'KIA', 'KIA Bayi Kecil', 'IMD',
      'Nama Orang Tua', 'NIK Orang Tua', 'No. KK', 'HP Orang Tua', 'Alamat',
      'TB/PB (cm)', 'Cara Ukur', 'BB (kg)', 'Vit A', 'ASI 1', 'ASI 2', 'ASI 3', 'ASI 4', 'ASI 5', 'ASI 6',
      'LILA (cm)', 'Lingkar Kepala (cm)', 'Kelas Ibu Balita', 'Punya BPJS', 'Air Bersih', 'Jamban Sehat',
      'Imunisasi', 'Ada yang Merokok', 'Riwayat Kecacingan', 'Riwayat Ibu KEK', 'Penyakit Penyerta',
      'Riwayat Gula Darah', 'Demografi Anak', 'Penyakit Kusta', 'Frambusia/Papiloma', 'Scabies',
      'Daya Dengar', 'Daya Lihat', 'Serumen Impaksi', 'Infeksi Telinga', 'Kondisi Mata',
      'Jumlah Gigi Karies', 'Batuk (TB)', 'BB Turun 2 Bulan', 'Demam > 2 Minggu', 'Lesu/Kurang Aktif',
      'Pembesaran KGB', 'Radiologi Toraks',
    ]
    const anakRows: (string | number)[][] = []
    groupList.forEach((g) => {
      g.visits.forEach((visit) => {
        const child = model.childrenById.get(visit.child_id)
        const parent = child?.parent_id ? model.parentsById.get(child.parent_id) : undefined
        const umur = visit.age_years !== null && visit.age_years !== undefined && visit.age_years !== ''
          ? `${visit.age_years} Tahun ${visit.age_months ?? '-'} Bulan ${visit.age_days ?? '-'} Hari`
          : posyanduAgeText(posyanduAgeParts(child?.birth_date ?? '', visit.exam_date ?? ''))
        anakRows.push([
          anakRows.length + 1, text(visit, 'exam_date'), text(visit, 'status'), text(visit, 'patient_target'),
          visit.kelurahan_id ? kelName(visit.kelurahan_id) : '', visit.rw_id ? rwNameOf(visit.rw_id) : '', visit.rt_id ? rtNameOf(visit.rt_id) : '',
          model.posyanduById.get(visit.posyandu_id)?.name ?? '',
          child?.full_name ?? '', child?.nik ?? '', child?.birth_date ?? '', umur, child?.gender ?? '', child?.child_order ?? '', child?.pregnancy_age ?? '',
          child?.birth_weight_kg ?? '', child?.birth_length_cm ?? '', child?.birth_head_circ_cm ?? '', child?.kia ?? '', child?.kia_small_baby ?? '', child?.imd ?? '',
          parent?.full_name ?? '', parent?.nik ?? '', parent?.kk_number ?? '', parent?.phone ?? '', parent?.address ?? '',
          text(visit, 'body_length_cm'), text(visit, 'measuring_method'), text(visit, 'weight_kg'), text(visit, 'vitamin_a'),
          text(visit, 'asi_month_1'), text(visit, 'asi_month_2'), text(visit, 'asi_month_3'), text(visit, 'asi_month_4'), text(visit, 'asi_month_5'), text(visit, 'asi_month_6'),
          text(visit, 'arm_cm'), text(visit, 'head_circ_cm'), numText(visit, 'mother_toddler_class'), numText(visit, 'has_bpjs'), numText(visit, 'clean_water'), numText(visit, 'healthy_latrine'),
          numText(visit, 'immunization'), numText(visit, 'household_smoker'), numText(visit, 'deworming_history'), numText(visit, 'mother_kek_history'), numText(visit, 'comorbid'),
          text(visit, 'blood_sugar_history'), text(visit, 'disability_status'), text(visit, 'leprosy_status'), text(visit, 'frambusia_status'), text(visit, 'scabies_status'),
          text(visit, 'hearing_ability'), text(visit, 'vision_ability'), text(visit, 'cerumen_impaction'), text(visit, 'ear_infection'), text(visit, 'eye_condition'),
          text(visit, 'caries_count'), text(visit, 'cough_status'), text(visit, 'weight_loss_2mo'), text(visit, 'prolonged_fever'), text(visit, 'lethargic'),
          text(visit, 'lymph_node_enlargement'), text(visit, 'chest_xray'),
        ])
      })
    })
    addSheet('Detail CKG POSYANDU', anakHeader, anakRows)

    // 6. Temuan & Anomali
    addSheet('Temuan', ['No', 'Tingkat', 'Kategori', 'No. KK', 'NIK', 'Judul Temuan', 'Detail', 'Nama Keluarga', 'Modul Terkait'], findingList.map((f, i) => {
      const g = model.groupsByKey.get(f.groupKey)
      return [
        i + 1,
        f.severity.toUpperCase(),
        f.kategoriLabel,
        f.kk,
        f.nik,
        f.judul,
        f.detail,
        g?.namaUtama ?? '',
        g ? [g.hasEntry ? 'Entry Data' : '', g.hasAdult ? 'CKG & POSBINDU' : '', g.hasAnak ? 'CKG & POSYANDU' : ''].filter(Boolean).join(', ') : '',
      ]
    }))

    const today = new Date().toISOString().slice(0, 10)
    XLSX.writeFile(wb, `pemetaan_data_${today}.xlsx`)
  }

  // ---------- Render ----------
  if (loading) return <section className="master-page"><div className="empty-state"><span>🔗</span><h2>Memuat data pemetaan lintas modul…</h2><p>Mengambil data Entry Data, CKG &amp; POSBINDU, dan CKG &amp; POSYANDU.</p></div></section>

  const severityTone = (severity: PemetaanFindingSeverity) => severity === 'tinggi' ? 'danger' : severity === 'sedang' ? 'warn' : 'muted'
  const severityLabel = (severity: PemetaanFindingSeverity) => severity === 'tinggi' ? 'TINGGI' : severity === 'sedang' ? 'SEDANG' : 'INFO'
  const groupByKey = (key: string) => model.groupsByKey.get(key)

  return <section className="master-page pemetaan-page">
    <div className="page-heading">
      <div>
        <p className="eyebrow">PEMETAAN DATA</p>
        <h1>Pemetaan Data KK &amp; NIK</h1>
        <p>Menghubungkan dan mencocokkan data Entry Data, CKG &amp; POSBINDU, dan CKG &amp; POSYANDU berdasarkan No. Kartu Keluarga (KK) dan NIK. Modul ini baca saja — tidak mengubah data modul asal.</p>
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <button className="secondary" onClick={() => void loadAll()} type="button" disabled={loading}>Muat Ulang</button>
        <button className="secondary" onClick={exportPemetaanExcel} type="button">Export Excel</button>
      </div>
    </div>

    {error && <div className="error-message">{error}</div>}

    <div className="module-tabs">
      <button className={tab === 'ringkasan' ? 'active' : ''} onClick={() => setTab('ringkasan')} type="button">Ringkasan</button>
      <button className={tab === 'kk' ? 'active' : ''} onClick={() => setTab('kk')} type="button">Pemetaan KK</button>
      <button className={tab === 'nik' ? 'active' : ''} onClick={() => setTab('nik')} type="button">Pemetaan NIK</button>
      <button className={tab === 'temuan' ? 'active' : ''} onClick={() => setTab('temuan')} type="button">Temuan &amp; Anomali ({model.findings.length})</button>
    </div>

    {tab === 'ringkasan' && (
      <>
        <div className="stat-grid">
          <article className="stat-card"><span className="stat-icon coral">🔗</span><div><p>Kelompok Terpetakan</p><strong>{model.stats.totalGroups}</strong><small>Keluarga / kelompok KK-NIK</small></div></article>
          <article className="stat-card"><span className="stat-icon blue">🏠</span><div><p>No. KK Unik</p><strong>{model.stats.totalKk}</strong><small>Dari Entry Data &amp; CKG &amp; POSYANDU</small></div></article>
          <article className="stat-card"><span className="stat-icon teal">🪪</span><div><p>NIK Unik</p><strong>{model.stats.totalNik}</strong><small>Lintas ketiga modul</small></div></article>
          <article className="stat-card"><span className="stat-icon green">🧩</span><div><p>KK Lintas Modul</p><strong>{model.groups.filter((g) => g.moduleCount >= 2).length}</strong><small>Terhubung di ≥ 2 modul</small></div></article>
          <article className="stat-card"><span className="stat-icon purple">🧬</span><div><p>Keterkaitan 3 Modul</p><strong>{model.groups.filter((g) => g.moduleCount >= 3).length}</strong><small>Entry + CKG &amp; POSBINDU + CKG &amp; POSYANDU</small></div></article>
          <article className="stat-card"><span className="stat-icon gold">⚠️</span><div><p>Temuan Data</p><strong>{model.findings.length}</strong><small>{model.stats.findingsBySeverity.tinggi} tinggi · {model.stats.findingsBySeverity.sedang} sedang · {model.stats.findingsBySeverity.info} info</small></div></article>
        </div>

        <div className="dash-grid">
          <article className="insight-card">
            <header>
              <span className="insight-icon">🧩</span>
              <h3>Komposisi Keterkaitan Modul</h3>
              <em className="badge neutral">{model.stats.totalGroups} kelompok</em>
            </header>
            <p className="insight-hint">Jumlah kelompok KK-NIK menurut modul tempat datanya ditemukan.</p>
            <ul className="insight-list">
              {model.stats.combos.map((combo) => (
                <li key={combo.key}><span>{combo.label}</span><b>{combo.count} kelompok</b></li>
              ))}
            </ul>
          </article>

          <article className="insight-card">
            <header>
              <span className="insight-icon">📊</span>
              <h3>Cakupan Data &amp; Kualitas Pemetaan</h3>
            </header>
            <ul className="insight-list" style={{ marginTop: '10px' }}>
              <li><span>Entry Data</span><b>{model.stats.entryCards} kartu KK · {model.stats.entryRows} entry</b></li>
              <li><span>CKG &amp; POSBINDU (dewasa)</span><b>{model.stats.participants} peserta · {model.stats.exams} pemeriksaan</b></li>
              <li><span>CKG &amp; POSYANDU (anak)</span><b>{model.stats.parents} orang tua · {model.stats.children} anak · {model.stats.visits} kunjungan</b></li>
              <li><span>Peserta CKG &amp; POSBINDU terhubung ke No. KK</span><b>{model.stats.participantsLinked} dari {model.stats.participants}</b></li>
              <li><span>Kelompok dengan temuan / anomali</span><b>{model.stats.groupsWithFindings} kelompok</b></li>
              <li><span>Kelompok belum terhubung ke No. KK</span><b>{model.stats.groupsNoKk} kelompok</b></li>
              <li><span>Temuan berat / sedang / info</span><b>{model.stats.findingsBySeverity.tinggi} / {model.stats.findingsBySeverity.sedang} / {model.stats.findingsBySeverity.info}</b></li>
            </ul>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
              <button className="secondary" onClick={() => setTab('kk')} type="button">Lihat Pemetaan KK</button>
              <button className="secondary" onClick={() => setTab('nik')} type="button">Lihat Pemetaan NIK</button>
              <button className="secondary" onClick={() => setTab('temuan')} type="button">Lihat Temuan</button>
            </div>
          </article>
        </div>

        <div className="chart-card" style={{ marginTop: '16px' }}>
          <header>
            <h3>Cara Kerja Pemetaan</h3>
          </header>
          <ul style={{ margin: '10px 0 0', paddingLeft: '18px', fontSize: '13px', color: 'var(--muted)', display: 'grid', gap: '6px' }}>
            <li><strong>No. KK sama</strong> → kartu keluarga pada Entry Data dan orang tua pada CKG &amp; POSYANDU otomatis menjadi satu kelompok keluarga, termasuk seluruh anak di bawah orang tua tersebut.</li>
            <li><strong>NIK sama</strong> → NIK kepala keluarga di Entry Data, NIK peserta CKG &amp; POSBINDU, NIK orang tua, dan NIK anak di CKG &amp; POSYANDU saling dihubungkan walau No. KK berbeda/kosong.</li>
            <li><strong>Anak → Orang Tua → KK</strong> → kunjungan anak (CKG &amp; POSYANDU) terhubung ke keluarga melalui data orang tua, lalu ke Entry Data melalui No. KK/NIK orang tua; peserta dewasa terhubung melalui No. KK atau NIK.</li>
            <li><strong>Temuan</strong> menandai nama yang berbeda untuk NIK sama, NIK di beberapa KK, NIK/KK tidak 16 digit, NIK kepala/orang tua yang tidak cocok, KK tanpa NIK, anak tanpa orang tua/kunjungan, serta wilayah yang berbeda antar modul.</li>
            <li>Tab <strong>Pemetaan KK</strong> dan <strong>Pemetaan NIK</strong> menyediakan tombol <strong>Detail</strong> untuk melihat seluruh data terkait; jawaban kuesioner Entry Data dapat dimuat per kartu keluarga di dalam detail.</li>
          </ul>
        </div>
      </>
    )}

    {tab === 'kk' && (
      <>
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Pencarian Bebas
              <input type="text" value={kkSearch} onChange={(e) => setKkSearch(e.target.value)}
                placeholder="Cari No. KK, NIK, nama, alamat, wilayah, atau temuan..." />
            </label>
            <label>Kelurahan
              <select value={kkKelurahanId} onChange={(e) => setKkKelurahanId(e.target.value)}>
                <option value="">Semua Kelurahan</option>
                {kelurahan.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>Status Keterkaitan
              <select value={kkRelation} onChange={(e) => setKkRelation(e.target.value)}>
                <option value="all">Semua</option>
                <option value="cross">Lintas modul (≥ 2 modul)</option>
                <option value="all3">Ketiga modul</option>
                <option value="entry-adult">Entry Data + CKG &amp; POSBINDU</option>
                <option value="entry-anak">Entry Data + CKG &amp; POSYANDU</option>
                <option value="adult-anak">CKG &amp; POSBINDU + CKG &amp; POSYANDU</option>
                <option value="entry">Entry Data</option>
                <option value="adult">CKG &amp; POSBINDU</option>
                <option value="anak">CKG &amp; POSYANDU</option>
                <option value="unlinked">Belum terhubung ke No. KK</option>
              </select>
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {kkPaged.items.length > 0 ? `${(kkPaged.safe - 1) * PAGE_SIZE + 1}–${(kkPaged.safe - 1) * PAGE_SIZE + kkPaged.items.length} ` : ''}dari {filteredGroups.length} kelompok{filteredGroups.length !== model.groups.length ? ` (total ${model.groups.length} kelompok)` : ''}{kkPaged.totalPages > 1 ? ` · Halaman ${kkPaged.safe} dari ${kkPaged.totalPages}` : ''}
              </span>
              <button className="secondary" type="button" onClick={() => { setKkSearch(''); setKkKelurahanId(''); setKkRelation('all') }}>Reset Filter</button>
            </div>
            {kkPaged.totalPages > 1 && (
              <div className="filter-pager" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="secondary" type="button" disabled={kkPaged.safe <= 1} onClick={() => setKkPage(kkPaged.safe - 1)}>← Sebelumnya</button>
                <span style={{ color: 'var(--muted)' }}>Halaman {kkPaged.safe} dari {kkPaged.totalPages} (per halaman {PAGE_SIZE} kelompok)</span>
                <button className="secondary" type="button" disabled={kkPaged.safe >= kkPaged.totalPages} onClick={() => setKkPage(kkPaged.safe + 1)}>Berikutnya →</button>
              </div>
            )}
          </div>
        </div>

        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '50px' }}>No</th>
                <th>No. KK</th>
                <th>Nama Keluarga</th>
                <th>NIK</th>
                <th>Wilayah</th>
                <th>Entry Data</th>
                <th>CKG &amp; POSBINDU</th>
                <th>CKG &amp; POSYANDU</th>
                <th>Keterkaitan</th>
                <th>Temuan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredGroups.length === 0 && (
                <tr><td colSpan={11} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada kelompok KK-NIK yang cocok dengan filter aktif. Ubah kata kunci/filter atau klik Reset Filter.</td></tr>
              )}
              {kkPaged.items.map((g, index) => (
                <tr key={g.key}>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{(kkPaged.safe - 1) * PAGE_SIZE + index + 1}</td>
                  <td>
                    {g.kkNumbers.length === 0 && <span style={{ color: 'var(--muted)' }}>—</span>}
                    {g.kkNumbers.slice(0, 2).map((kk) => <div key={kk} style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{kk}</div>)}
                    {g.kkNumbers.length > 2 && <small style={{ color: 'var(--muted)' }}>+{g.kkNumbers.length - 2} KK lain</small>}
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{g.namaUtama}</div>
                    <small style={{ color: 'var(--muted)' }}>{g.namaList.length} nama · {g.niks.length} NIK</small>
                  </td>
                  <td>
                    {g.niks.length === 0 && <span style={{ color: 'var(--muted)' }}>—</span>}
                    {g.niks.slice(0, 2).map((nik) => <div key={nik} style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>{nik}</div>)}
                    {g.niks.length > 2 && <small style={{ color: 'var(--muted)' }}>+{g.niks.length - 2} NIK lain</small>}
                  </td>
                  <td style={{ fontSize: '12px' }}>
                    {g.wilayahLabels.length === 0 ? '-' : g.wilayahLabels.slice(0, 2).map((w) => <div key={w}>{w}</div>)}
                    {g.wilayahLabels.length > 2 && <small style={{ color: 'var(--muted)' }}>+{g.wilayahLabels.length - 2} lainnya</small>}
                  </td>
                  <td>
                    {g.hasEntry ? <MapChip tone="entry">Entry: {g.cards.length} KK</MapChip> : <span style={{ color: 'var(--muted)' }}>—</span>}
                  </td>
                  <td>
                    {g.hasAdult ? <MapChip tone="adult">CKG &amp; POSBINDU: {g.participants.length} peserta · {g.exams.length} periksa</MapChip> : <span style={{ color: 'var(--muted)' }}>—</span>}
                  </td>
                  <td>
                    {g.hasAnak ? <MapChip tone="anak">CKG &amp; POSYANDU: {g.children.length} anak · {g.visits.length} kunjungan</MapChip> : <span style={{ color: 'var(--muted)' }}>—</span>}
                  </td>
                  <td style={{ fontSize: '12px' }}>
                    {g.linkMethods.length > 0
                      ? g.linkMethods.map((m) => <div key={m} style={{ marginBottom: '3px' }}>{m}</div>)
                      : <span style={{ color: 'var(--muted)' }}>{g.moduleCount > 1 ? 'Terhubung tidak langsung' : 'Satu modul'}</span>}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    {g.findings.length > 0 ? <MapChip tone={g.findings.some((f) => f.severity === 'tinggi') ? 'danger' : g.findings.some((f) => f.severity === 'sedang') ? 'warn' : 'muted'}>{g.findings.length} temuan</MapChip> : <span style={{ color: 'var(--muted)' }}>—</span>}
                  </td>
                  <td>
                    <button className="text-button btn-detail" onClick={() => openGroupDetail(g.key)} type="button">Detail</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {kkPaged.totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '16px', flexWrap: 'wrap', borderTop: '1px solid var(--line)' }}>
              <button className="secondary" type="button" disabled={kkPaged.safe <= 1} onClick={() => setKkPage(kkPaged.safe - 1)}>← Sebelumnya</button>
              <span style={{ fontSize: '13px', color: 'var(--muted)' }}>Halaman {kkPaged.safe} dari {kkPaged.totalPages}</span>
              <button className="secondary" type="button" disabled={kkPaged.safe >= kkPaged.totalPages} onClick={() => setKkPage(kkPaged.safe + 1)}>Berikutnya →</button>
            </div>
          )}
        </div>
      </>
    )}

    {tab === 'nik' && (
      <>
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Pencarian Bebas
              <input type="text" value={nikSearch} onChange={(e) => setNikSearch(e.target.value)}
                placeholder="Cari NIK, nama, atau No. KK..." />
            </label>
            <label>Kehadiran Modul
              <select value={nikModule} onChange={(e) => setNikModule(e.target.value)}>
                <option value="all">Semua NIK</option>
                <option value="cross">Lintas modul (≥ 2 modul)</option>
                <option value="all3">Ketiga modul</option>
                <option value="entry">Ada di Entry Data</option>
                <option value="adult">Ada di CKG &amp; POSBINDU</option>
                <option value="anak">Ada di CKG &amp; POSYANDU</option>
                <option value="nokk">Belum terhubung No. KK</option>
              </select>
            </label>
            <label>Peran
              <select value={nikPeran} onChange={(e) => setNikPeran(e.target.value)}>
                <option value="all">Semua peran</option>
                <option value="kepala">Kepala Keluarga (Entry Data)</option>
                <option value="adult">Peserta CKG &amp; POSBINDU</option>
                <option value="ortu">Orang Tua (CKG &amp; POSYANDU)</option>
                <option value="anak">Anak (CKG &amp; POSYANDU)</option>
              </select>
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {nikPaged.items.length > 0 ? `${(nikPaged.safe - 1) * PAGE_SIZE + 1}–${(nikPaged.safe - 1) * PAGE_SIZE + nikPaged.items.length} ` : ''}dari {filteredNikRows.length} NIK{nikPaged.totalPages > 1 ? ` · Halaman ${nikPaged.safe} dari ${nikPaged.totalPages}` : ''}
              </span>
              <button className="secondary" type="button" onClick={() => { setNikSearch(''); setNikModule('all'); setNikPeran('all') }}>Reset Filter</button>
            </div>
            {nikPaged.totalPages > 1 && (
              <div className="filter-pager" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="secondary" type="button" disabled={nikPaged.safe <= 1} onClick={() => setNikPage(nikPaged.safe - 1)}>← Sebelumnya</button>
                <span style={{ color: 'var(--muted)' }}>Halaman {nikPaged.safe} dari {nikPaged.totalPages} (per halaman {PAGE_SIZE} NIK)</span>
                <button className="secondary" type="button" disabled={nikPaged.safe >= nikPaged.totalPages} onClick={() => setNikPage(nikPaged.safe + 1)}>Berikutnya →</button>
              </div>
            )}
          </div>
        </div>

        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '50px' }}>No</th>
                <th>NIK</th>
                <th>Nama</th>
                <th>No. KK</th>
                <th>Peran &amp; Modul</th>
                <th>Jumlah Data</th>
                <th>Temuan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredNikRows.length === 0 && (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada NIK yang cocok dengan filter aktif. Ubah kata kunci/filter atau klik Reset Filter.</td></tr>
              )}
              {nikPaged.items.map((row, index) => (
                <tr key={row.nik}>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{(nikPaged.safe - 1) * PAGE_SIZE + index + 1}</td>
                  <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{row.nik}</td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{row.namaUtama}</div>
                    {new Set(row.namaList.map((n) => mapNorm(n.nama))).size > 1 && <small style={{ color: '#b45309' }}>nama berbeda antar sumber</small>}
                  </td>
                  <td style={{ fontSize: '12px' }}>{row.kkNumbers.length ? row.kkNumbers.join(', ') : <span style={{ color: 'var(--muted)' }}>Belum terhubung</span>}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {row.hasEntry && <MapChip tone="entry">Entry Data</MapChip>}
                      {row.hasAdult && <MapChip tone="adult">CKG &amp; POSBINDU</MapChip>}
                      {row.hasAnak && <MapChip tone="anak">CKG &amp; POSYANDU</MapChip>}
                    </div>
                    <small style={{ color: 'var(--muted)', display: 'block', marginTop: '3px' }}>{row.peran.join(' · ')}</small>
                  </td>
                  <td style={{ fontSize: '12px' }}>
                    {row.entryCards.length > 0 && <div>Entry: {row.entryCards.length} kartu KK</div>}
                    {row.adultParticipants.length > 0 && <div>CKG &amp; POSBINDU: {row.adultParticipants.length} peserta · {row.adultExamCount} periksa</div>}
                    {row.parents.length > 0 && <div>Orang tua: {row.parents.length} data</div>}
                    {row.children.length > 0 && <div>Anak: {row.children.length} data · {row.childVisitCount} kunjungan</div>}
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    {row.findings.length > 0 ? <MapChip tone={row.findings.some((f) => f.severity === 'tinggi') ? 'danger' : row.findings.some((f) => f.severity === 'sedang') ? 'warn' : 'muted'}>{row.findings.length} temuan</MapChip> : <span style={{ color: 'var(--muted)' }}>—</span>}
                  </td>
                  <td>
                    <button className="text-button btn-detail" onClick={() => openNikDetail(row.nik)} type="button">Detail</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {nikPaged.totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '16px', flexWrap: 'wrap', borderTop: '1px solid var(--line)' }}>
              <button className="secondary" type="button" disabled={nikPaged.safe <= 1} onClick={() => setNikPage(nikPaged.safe - 1)}>← Sebelumnya</button>
              <span style={{ fontSize: '13px', color: 'var(--muted)' }}>Halaman {nikPaged.safe} dari {nikPaged.totalPages}</span>
              <button className="secondary" type="button" disabled={nikPaged.safe >= nikPaged.totalPages} onClick={() => setNikPage(nikPaged.safe + 1)}>Berikutnya →</button>
            </div>
          )}
        </div>
      </>
    )}

    {tab === 'temuan' && (
      <>
        <div className="stat-grid">
          <article className="stat-card"><span className="stat-icon coral">🔴</span><div><p>Temuan Tinggi</p><strong>{model.stats.findingsBySeverity.tinggi}</strong><small>Perlu penanganan/verifikasi</small></div></article>
          <article className="stat-card"><span className="stat-icon gold">🟠</span><div><p>Temuan Sedang</p><strong>{model.stats.findingsBySeverity.sedang}</strong><small>Perbedaan data antar sumber</small></div></article>
          <article className="stat-card"><span className="stat-icon blue">🔵</span><div><p>Informasi</p><strong>{model.stats.findingsBySeverity.info}</strong><small>Kelengkapan data</small></div></article>
          <article className="stat-card"><span className="stat-icon purple">📋</span><div><p>Kelompok Terdampak</p><strong>{model.stats.groupsWithFindings}</strong><small>Dari {model.stats.totalGroups} kelompok</small></div></article>
        </div>
        <div className="form-section filter-panel--compact">
          <div className="filter-grid cols-4 filter-grid--compact">
            <label>Pencarian Bebas
              <input type="text" value={temuanSearch} onChange={(e) => setTemuanSearch(e.target.value)}
                placeholder="Cari judul temuan, detail, No. KK, NIK, atau nama..." />
            </label>
            <label>Kategori Temuan
              <select value={temuanKategori} onChange={(e) => setTemuanKategori(e.target.value)}>
                <option value="all">Semua kategori</option>
                {Object.entries(PEMETAAN_CATEGORY_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label>Tingkat
              <select value={temuanSeverity} onChange={(e) => setTemuanSeverity(e.target.value)}>
                <option value="all">Semua tingkat</option>
                <option value="tinggi">Tinggi</option>
                <option value="sedang">Sedang</option>
                <option value="info">Info</option>
              </select>
            </label>
            <div className="filter-summary" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span className="filter-meta" style={{ color: 'var(--muted)' }}>
                Menampilkan {temuanPaged.items.length > 0 ? `${(temuanPaged.safe - 1) * PAGE_SIZE + 1}–${(temuanPaged.safe - 1) * PAGE_SIZE + temuanPaged.items.length} ` : ''}dari {filteredFindings.length} temuan{filteredFindings.length !== model.findings.length ? ` (total ${model.findings.length} temuan)` : ''}{temuanPaged.totalPages > 1 ? ` · Halaman ${temuanPaged.safe} dari ${temuanPaged.totalPages}` : ''}
              </span>
              <button className="secondary" type="button" onClick={() => { setTemuanSearch(''); setTemuanKategori('all'); setTemuanSeverity('all') }}>Reset Filter</button>
            </div>
            {temuanPaged.totalPages > 1 && (
              <div className="filter-pager" style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button className="secondary" type="button" disabled={temuanPaged.safe <= 1} onClick={() => setTemuanPage(temuanPaged.safe - 1)}>← Sebelumnya</button>
                <span style={{ color: 'var(--muted)' }}>Halaman {temuanPaged.safe} dari {temuanPaged.totalPages} (per halaman {PAGE_SIZE} temuan)</span>
                <button className="secondary" type="button" disabled={temuanPaged.safe >= temuanPaged.totalPages} onClick={() => setTemuanPage(temuanPaged.safe + 1)}>Berikutnya →</button>
              </div>
            )}
          </div>
        </div>
        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '50px' }}>No</th>
                <th>Tingkat</th>
                <th>Kategori</th>
                <th>Temuan</th>
                <th>No. KK / NIK</th>
                <th>Keluarga</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredFindings.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: 'var(--muted)' }}>Tidak ada temuan yang cocok dengan filter aktif.</td></tr>
              )}
              {temuanPaged.items.map((finding, index) => {
                const group = groupByKey(finding.groupKey)
                return (
                  <tr key={finding.id}>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{(temuanPaged.safe - 1) * PAGE_SIZE + index + 1}</td>
                    <td><MapChip tone={severityTone(finding.severity)}>{severityLabel(finding.severity)}</MapChip></td>
                    <td style={{ fontSize: '12.5px' }}>{finding.kategoriLabel}</td>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: '13px' }}>{finding.judul}</div>
                      <small style={{ color: 'var(--muted)', display: 'block', marginTop: '2px', lineHeight: 1.45 }}>{finding.detail}</small>
                    </td>
                    <td style={{ fontSize: '12px' }}>
                      {finding.kk && <div>KK: {finding.kk}</div>}
                      {finding.nik && <div>NIK: {finding.nik}</div>}
                      {!finding.kk && !finding.nik && <span style={{ color: 'var(--muted)' }}>—</span>}
                    </td>
                    <td style={{ fontSize: '12.5px' }}>{group?.namaUtama ?? '-'}</td>
                    <td>
                      <button className="text-button btn-detail" onClick={() => openGroupDetail(finding.groupKey)} type="button">Detail</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {temuanPaged.totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '16px', flexWrap: 'wrap', borderTop: '1px solid var(--line)' }}>
              <button className="secondary" type="button" disabled={temuanPaged.safe <= 1} onClick={() => setTemuanPage(temuanPaged.safe - 1)}>← Sebelumnya</button>
              <span style={{ fontSize: '13px', color: 'var(--muted)' }}>Halaman {temuanPaged.safe} dari {temuanPaged.totalPages}</span>
              <button className="secondary" type="button" disabled={temuanPaged.safe >= temuanPaged.totalPages} onClick={() => setTemuanPage(temuanPaged.safe + 1)}>Berikutnya →</button>
            </div>
          )}
        </div>
      </>
    )}

    {/* ==================== DETAIL KELUARGA (KK) ==================== */}
    {viewGroupKey && (() => {
      const group = model.groupsByKey.get(viewGroupKey)
      if (!group) return null
      return (
        <div className="modal-overlay" onClick={() => { setViewGroupKey(null); setAnswerState(null) }} role="presentation">
          <div
            className="modal-content"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: '1080px', width: '97%', margin: '30px auto', background: 'var(--paper)', borderRadius: '14px', padding: '22px 24px', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div>
                <p className="eyebrow" style={{ margin: 0 }}>DETAIL PEMETAAN KELUARGA (VIEW ONLY)</p>
                <h3 style={{ margin: '4px 0 4px' }}>{group.namaUtama} — {group.kkNumbers.length ? `KK ${group.kkNumbers.join(', ')}` : 'Belum terhubung ke No. KK'}</h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>{group.narrative}</p>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {group.hasEntry && <MapChip tone="entry">Entry Data: {group.cards.length} kartu KK · {new Set(group.cards.map((c) => c.entry_id)).size} entry</MapChip>}
                  {group.hasAdult && <MapChip tone="adult">CKG &amp; POSBINDU: {group.participants.length} peserta · {group.exams.length} pemeriksaan</MapChip>}
                  {group.hasAnak && <MapChip tone="anak">CKG &amp; POSYANDU: {group.parents.length} orang tua · {group.children.length} anak · {group.visits.length} kunjungan</MapChip>}
                  {group.findings.length > 0 && <MapChip tone={group.findings.some((f) => f.severity === 'tinggi') ? 'danger' : group.findings.some((f) => f.severity === 'sedang') ? 'warn' : 'muted'}>{group.findings.length} temuan</MapChip>}
                </div>
              </div>
              <button className="secondary" onClick={() => { setViewGroupKey(null); setAnswerState(null) }} type="button">Tutup</button>
            </div>

            <MapSection title="Ringkasan Keterkaitan">
              <MapFields>
                <MapField label="No. Kartu Keluarga" value={group.kkNumbers.length ? group.kkNumbers.join(', ') : '-'} />
                <MapField label="NIK Terkait" value={group.niks.length ? group.niks.join(', ') : '-'} />
                <MapField label="Nama-Nama Terkait" value={group.namaList.length ? group.namaList.join(' · ') : '-'} />
                <MapField label="Alamat" value={group.alamatList.length ? group.alamatList.join(' | ') : '-'} />
                <MapField label="Wilayah" value={group.wilayahLabels.length ? group.wilayahLabels.join(' | ') : '-'} />
                <MapField label="Metode Keterkaitan" value={group.linkMethods.length ? group.linkMethods.join('; ') : (group.moduleCount > 1 ? 'Terhubung tidak langsung (rantai KK/NIK)' : 'Hanya satu modul')} />
              </MapFields>
              <div style={{ marginTop: '10px', overflowX: 'auto' }}>
                <table className="data-table" style={{ fontSize: '12.5px' }}>
                  <thead><tr><th>NIK</th><th>Nama</th><th>Peran / Modul</th><th>Data</th></tr></thead>
                  <tbody>
                    {model.nikRows.filter((row) => row.groupKey === group.key).map((row) => (
                      <tr key={row.nik}>
                        <td style={{ fontWeight: 600 }}>{row.nik}</td>
                        <td>{row.namaUtama}</td>
                        <td>{row.peran.join(' · ')}</td>
                        <td>{row.ringkasan}</td>
                      </tr>
                    ))}
                    {group.niks.length === 0 && <tr><td colSpan={4} style={{ color: 'var(--muted)' }}>Belum ada NIK pada data kelompok ini.</td></tr>}
                  </tbody>
                </table>
              </div>
            </MapSection>

            {group.findings.length > 0 && (
              <MapSection title="Temuan / Anomali Kelompok" count={group.findings.length}>
                <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '12.5px' }}>
                  {group.findings.map((finding) => (
                    <li key={finding.id}>
                      <MapChip tone={severityTone(finding.severity)}>{severityLabel(finding.severity)}</MapChip>{' '}
                      <strong>{finding.judul}</strong>
                      <div style={{ color: 'var(--muted)', marginTop: '2px' }}>{finding.detail}</div>
                    </li>
                  ))}
                </ul>
              </MapSection>
            )}

            <MapSection title="Data Entry Data" count={group.cards.length}>
              {group.cards.length === 0 && <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>Tidak ada data Entry Data untuk kelompok ini.</p>}
              {group.cards.map((card) => {
                const entry = model.entriesById.get(card.entry_id)
                const officer = entry ? model.officersById.get(entry.officer_id) : undefined
                const answersOpen = answerState?.cardId === card.id
                return (
                  <div key={card.id} style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '12px', marginBottom: '10px', background: '#fcfdff' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '8px' }}>
                      <div>
                        <MapChip tone="entry">Entry #{entry?.entry_number ?? '-'} · {entry?.entry_date ?? '-'}</MapChip>{' '}
                        <span style={{ fontSize: '12.5px', color: 'var(--muted)' }}>Petugas: {officer?.full_name ?? officer?.username ?? entry?.officer_id ?? '-'} · {wilayahText(entry?.kelurahan_id, entry?.rw_id, entry?.rt_id)}</span>
                      </div>
                      <button className="text-button btn-detail" type="button" onClick={() => { if (answersOpen) setAnswerState(null); else void loadCardAnswers(card.id) }}>
                        {answersOpen ? 'Tutup Jawaban Kuesioner' : 'Lihat Jawaban Kuesioner'}
                      </button>
                    </div>
                    <MapFields>
                      <MapField label="No. KK" value={card.kk_number || '-'} />
                      <MapField label="Kepala Keluarga" value={card.kepala_keluarga || '-'} />
                      <MapField label="NIK Kepala Keluarga" value={card.nik_kepala_keluarga || '-'} />
                      <MapField label="Alamat" value={card.address || '-'} />
                      <MapField label="Total Jiwa" value={PEMETAAN_DASH(card.total_jiwa)} />
                      <MapField label="Jiwa Menetap" value={PEMETAAN_DASH(card.jiwa_menetap)} />
                      <MapField label="Total Jamban" value={PEMETAAN_DASH(card.jamban_count)} />
                      <MapField label="Urutan KK dalam Entry" value={PEMETAAN_DASH(card.kk_sequence)} />
                    </MapFields>
                    {answersOpen && (
                      <div style={{ marginTop: '10px', borderTop: '1px dashed var(--line)', paddingTop: '10px', fontSize: '12.5px' }}>
                        {answerState?.loading && <span style={{ color: 'var(--muted)' }}>Memuat jawaban kuesioner…</span>}
                        {answerState?.error && <span style={{ color: '#b91c1c' }}>Gagal memuat jawaban: {answerState.error}</span>}
                        {answerState && !answerState.loading && !answerState.error && answerState.answers && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px 18px' }}>
                            {Object.keys(questionnaireData).map((pillar) => {
                              const rows = questionnaireData[pillar].filter((q) => answerState.answers?.has(q.code))
                              if (rows.length === 0) return null
                              return (
                                <div key={pillar}>
                                  <strong style={{ display: 'block', marginBottom: '4px' }}>{PEMETAAN_PILLAR_LABELS[pillar] ?? pillar}</strong>
                                  <ul style={{ margin: 0, paddingLeft: '16px', display: 'grid', gap: '2px' }}>
                                    {rows.map((q) => (
                                      <li key={q.code}><span style={{ color: 'var(--muted)' }}>{q.text}:</span> <strong>{answerState.answers?.get(q.code) ? 'Ya' : 'Tidak'}</strong></li>
                                    ))}
                                  </ul>
                                </div>
                              )
                            })}
                            {answerState.answers.size === 0 && <span style={{ color: 'var(--muted)' }}>Belum ada jawaban kuesioner untuk kartu keluarga ini.</span>}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </MapSection>

            <MapSection title="Data CKG & POSBINDU (Dewasa)" count={group.participants.length}>
              {group.participants.length === 0 && <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>Tidak ada peserta CKG &amp; POSBINDU yang terhubung ke kelompok ini.</p>}
              {group.participants.map((participant) => {
                const pExams = group.exams.filter((ex) => ex.participant_id === participant.id)
                return (
                  <div key={participant.id} style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '12px', marginBottom: '10px', background: '#fcfdff' }}>
                    <div style={{ marginBottom: '8px' }}>
                      <MapChip tone="adult">Peserta · {participant.full_name || '-'}</MapChip>{' '}
                      <span style={{ fontSize: '12.5px', color: 'var(--muted)' }}>{pExams.length} pemeriksaan · Posyandu {model.posyanduById.get(participant.posyandu_id)?.name ?? '-'}</span>
                    </div>
                    <MapFields>
                      <MapField label="NIK" value={participant.nik || '-'} />
                      <MapField label="No. KK" value={participant.kk_number || '-'} />
                      <MapField label="Tanggal Lahir / Umur" value={`${PEMETAAN_DASH(participant.birth_date)} (${mapAgeText(participant.birth_date, new Date().toISOString().slice(0, 10))})`} />
                      <MapField label="Jenis Kelamin" value={PEMETAAN_DASH(participant.gender)} />
                      <MapField label="Pendidikan" value={PEMETAAN_DASH(participant.education_level)} />
                      <MapField label="Pekerjaan" value={PEMETAAN_DASH(participant.occupation)} />
                      <MapField label="Golongan Darah" value={PEMETAAN_DASH(participant.blood_type)} />
                      <MapField label="No. Telp/HP" value={PEMETAAN_DASH(participant.phone)} />
                      <MapField label="Alamat" value={PEMETAAN_DASH(participant.address)} />
                      <MapField label="Posyandu / Wilayah" value={`${model.posyanduById.get(participant.posyandu_id)?.name ?? '-'} · ${participant.wilayah || '-'}`} />
                      <MapField label="Kelurahan / RW / RT" value={wilayahText(participant.kelurahan_id, participant.rw_id, participant.rt_id)} />
                    </MapFields>
                    {pExams.length > 0 && (
                      <div style={{ marginTop: '10px', overflowX: 'auto' }}>
                        <table className="data-table" style={{ fontSize: '12px' }}>
                          <thead>
                            <tr>
                              <th>Tanggal</th><th>Sasaran</th><th>BB</th><th>TB</th><th>LP</th><th>LiLA</th><th>TD</th><th>Gula</th><th>Kolesterol</th><th>Asam Urat</th>
                              <th>Merokok</th><th>Olahraga</th><th>Karies</th><th>Kacamata</th><th>Pendengaran</th><th>Kemandirian / Skrining</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pExams.map((exam) => (
                              <tr key={exam.id}>
                                <td style={{ whiteSpace: 'nowrap' }}>{exam.exam_date || '-'}</td>
                                <td>{exam.patient_target || '-'}</td>
                                <td>{PEMETAAN_DASH(exam.weight_kg)}</td>
                                <td>{PEMETAAN_DASH(exam.height_cm)}</td>
                                <td>{PEMETAAN_DASH(exam.waist_cm)}</td>
                                <td>{PEMETAAN_DASH(exam.arm_cm)}</td>
                                <td>{exam.bp_sistolik && exam.bp_diastolik ? `${exam.bp_sistolik}/${exam.bp_diastolik}` : '-'}</td>
                                <td>{exam.blood_sugar_result ?? '-'}{exam.blood_sugar_type ? ` (${exam.blood_sugar_type})` : ''}</td>
                                <td>{PEMETAAN_DASH(exam.cholesterol)}</td>
                                <td>{PEMETAAN_DASH(exam.uric_acid)}</td>
                                <td>{PEMETAAN_DASH(exam.smoking_status)}</td>
                                <td>{PEMETAAN_DASH(exam.exercise)}</td>
                                <td>{PEMETAAN_DASH(exam.dental_caries)}{exam.caries_count ? ` (${exam.caries_count})` : ''}</td>
                                <td>{PEMETAAN_DASH(exam.uses_glasses)}</td>
                                <td>{[exam.hearing_left ? `Kiri: ${exam.hearing_left}` : '', exam.hearing_right ? `Kanan: ${exam.hearing_right}` : ''].filter(Boolean).join(' · ') || '-'}</td>
                                <td>{[exam.independence_level ? (POSYANDU_INDEPENDENCE_LABELS[String(exam.independence_level)] || exam.independence_level) : '', exam.elderly_screening_result].filter(Boolean).join(' · ') || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              })}
            </MapSection>

            <MapSection title="Data CKG & POSYANDU (Anak)" count={group.children.length}>
              {group.parents.length > 0 && (
                <div style={{ marginBottom: '12px' }}>
                  <strong style={{ fontSize: '13px', display: 'block', marginBottom: '6px' }}>Orang Tua / Wali ({group.parents.length})</strong>
                  {group.parents.map((parent) => (
                    <div key={parent.id} style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '10px', marginBottom: '8px', background: '#fcfdff' }}>
                      <MapFields>
                        <MapField label="Nama Orang Tua" value={parent.full_name || '-'} />
                        <MapField label="NIK Orang Tua" value={parent.nik || '-'} />
                        <MapField label="No. KK" value={parent.kk_number || '-'} />
                        <MapField label="No. HP" value={parent.phone || '-'} />
                        <MapField label="Alamat" value={parent.address || '-'} />
                      </MapFields>
                    </div>
                  ))}
                </div>
              )}
              {group.children.length === 0 && <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>Tidak ada data anak CKG &amp; POSYANDU yang terhubung ke kelompok ini.</p>}
              {group.children.length > 0 && <strong style={{ fontSize: '13px', display: 'block', marginBottom: '6px' }}>Anak ({group.children.length})</strong>}
              {group.children.map((child) => {
                const parent = child.parent_id ? model.parentsById.get(child.parent_id) : undefined
                const cVisits = group.visits.filter((v) => v.child_id === child.id)
                return (
                  <div key={child.id} style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '12px', marginBottom: '10px', background: '#fcfdff' }}>
                    <div style={{ marginBottom: '8px' }}>
                      <MapChip tone="anak">Anak · {child.full_name || '-'}</MapChip>{' '}
                      <span style={{ fontSize: '12.5px', color: 'var(--muted)' }}>{cVisits.length} kunjungan · Orang tua: {parent?.full_name || '-'}</span>
                    </div>
                    <MapFields>
                      <MapField label="NIK Anak" value={child.nik || '-'} />
                      <MapField label="Tanggal Lahir / Umur" value={`${PEMETAAN_DASH(child.birth_date)} (${mapAgeText(child.birth_date, new Date().toISOString().slice(0, 10))})`} />
                      <MapField label="Jenis Kelamin" value={PEMETAAN_DASH(child.gender)} />
                      <MapField label="Anak-ke" value={PEMETAAN_DASH(child.child_order)} />
                      <MapField label="Usia Hamil (minggu)" value={PEMETAAN_DASH(child.pregnancy_age)} />
                      <MapField label="Berat Lahir (kg)" value={PEMETAAN_DASH(child.birth_weight_kg)} />
                      <MapField label="Panjang Lahir (cm)" value={PEMETAAN_DASH(child.birth_length_cm)} />
                      <MapField label="Lingkar Kepala Lahir (cm)" value={PEMETAAN_DASH(child.birth_head_circ_cm)} />
                      <MapField label="KIA / KIA Bayi Kecil / IMD" value={`${PEMETAAN_DASH(child.kia)} / ${PEMETAAN_DASH(child.kia_small_baby)} / ${PEMETAAN_DASH(child.imd)}`} />
                      <MapField label="Orang Tua / No. KK" value={`${parent?.full_name || '-'} (${parent?.nik || '-'}) · KK ${parent?.kk_number || '-'}`} />
                      <MapField label="HP Orang Tua / Alamat" value={`${parent?.phone || '-'} · ${parent?.address || '-'}`} />
                    </MapFields>
                    {cVisits.length > 0 && (
                      <div style={{ marginTop: '10px', overflowX: 'auto' }}>
                        <table className="data-table" style={{ fontSize: '12px' }}>
                          <thead>
                            <tr>
                              <th>Tanggal</th><th>Status</th><th>Sasaran</th><th>Posyandu</th><th>TB/PB</th><th>BB</th><th>LiLA</th><th>Lingkar Kepala</th>
                              <th>Vit A</th><th>ASI 1–6</th><th>Imunisasi</th><th>Karies</th><th>Daya Dengar</th><th>Daya Lihat</th><th>Batuk (TB)</th><th>Kusta / Scabies</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cVisits.map((visit) => (
                              <tr key={visit.id}>
                                <td style={{ whiteSpace: 'nowrap' }}>{visit.exam_date || '-'}</td>
                                <td>{visit.status === 'draft' ? 'DRAFT' : 'FINAL'}</td>
                                <td>{visit.patient_target || '-'}</td>
                                <td>{model.posyanduById.get(visit.posyandu_id)?.name ?? '-'}</td>
                                <td>{PEMETAAN_DASH(visit.body_length_cm)}</td>
                                <td>{PEMETAAN_DASH(visit.weight_kg)}</td>
                                <td>{PEMETAAN_DASH(visit.arm_cm)}</td>
                                <td>{PEMETAAN_DASH(visit.head_circ_cm)}</td>
                                <td>{PEMETAAN_DASH(visit.vitamin_a)}</td>
                                <td>{[1, 2, 3, 4, 5, 6].map((n) => visit[`asi_month_${n}`] === 'Ya' ? n : '').filter(Boolean).join(',') || '-'}</td>
                                <td>{PEMETAAN_DASH(ckgNumText(visit.immunization))}</td>
                                <td>{PEMETAAN_DASH(visit.caries_count)}</td>
                                <td>{PEMETAAN_DASH(visit.hearing_ability)}</td>
                                <td>{PEMETAAN_DASH(visit.vision_ability)}</td>
                                <td>{PEMETAAN_DASH(visit.cough_status)}</td>
                                <td>{[visit.leprosy_status && visit.leprosy_status !== 'Tidak Ada' ? `Kusta: ${visit.leprosy_status}` : '', visit.scabies_status && visit.scabies_status !== 'Tidak Ada' ? `Scabies: ${visit.scabies_status}` : ''].filter(Boolean).join(' · ') || '-'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              })}
            </MapSection>
          </div>
        </div>
      )
    })()}

    {/* ==================== DETAIL NIK ==================== */}
    {viewNik && (() => {
      const row = model.nikRows.find((item) => item.nik === viewNik)
      if (!row) return null
      const group = model.groupsByKey.get(row.groupKey)
      return (
        <div className="modal-overlay" onClick={() => setViewNik(null)} role="presentation">
          <div
            className="modal-content"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: '1000px', width: '97%', margin: '30px auto', background: 'var(--paper)', borderRadius: '14px', padding: '22px 24px', maxHeight: '88vh', overflowY: 'auto', boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start', marginBottom: '14px' }}>
              <div>
                <p className="eyebrow" style={{ margin: 0 }}>DETAIL PEMETAAN NIK (VIEW ONLY)</p>
                <h3 style={{ margin: '4px 0 4px' }}>{row.namaUtama} — NIK {row.nik}</h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>{row.ringkasan}</p>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {row.hasEntry && <MapChip tone="entry">Entry Data: {row.entryCards.length} kartu KK</MapChip>}
                  {row.hasAdult && <MapChip tone="adult">CKG &amp; POSBINDU: {row.adultExamCount} pemeriksaan</MapChip>}
                  {row.hasAnak && <MapChip tone="anak">CKG &amp; POSYANDU: {row.childVisitCount} kunjungan anak</MapChip>}
                  {row.findings.length > 0 && <MapChip tone={row.findings.some((f) => f.severity === 'tinggi') ? 'danger' : row.findings.some((f) => f.severity === 'sedang') ? 'warn' : 'muted'}>{row.findings.length} temuan</MapChip>}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {group && <button className="secondary" onClick={() => { setViewNik(null); openGroupDetail(group.key) }} type="button">Buka Detail Keluarga</button>}
                <button className="secondary" onClick={() => setViewNik(null)} type="button">Tutup</button>
              </div>
            </div>

            <MapSection title="Identitas & Wujud NIK di Setiap Modul">
              <MapFields>
                <MapField label="NIK" value={row.nik} />
                <MapField label="Nama Utama" value={row.namaUtama} />
                <MapField label="No. KK" value={row.kkNumbers.length ? row.kkNumbers.join(', ') : 'Belum terhubung ke No. KK'} />
                <MapField label="Peran" value={row.peran.join(' · ') || '-'} />
              </MapFields>
              {row.namaList.length > 0 && (
                <ul style={{ margin: '10px 0 0', paddingLeft: '18px', display: 'grid', gap: '4px', fontSize: '12.5px' }}>
                  {row.namaList.map((item, idx) => <li key={`${item.modul}-${idx}`}><strong>{item.modul}:</strong> {item.nama || '-'}</li>)}
                </ul>
              )}
              {group && <p style={{ margin: '10px 0 0', fontSize: '12.5px', color: 'var(--muted)' }}>{group.narrative}</p>}
            </MapSection>

            {row.findings.length > 0 && (
              <MapSection title="Temuan / Anomali NIK" count={row.findings.length}>
                <ul style={{ margin: 0, paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '12.5px' }}>
                  {row.findings.map((finding) => (
                    <li key={finding.id}>
                      <MapChip tone={severityTone(finding.severity)}>{severityLabel(finding.severity)}</MapChip>{' '}
                      <strong>{finding.judul}</strong>
                      <div style={{ color: 'var(--muted)', marginTop: '2px' }}>{finding.detail}</div>
                    </li>
                  ))}
                </ul>
              </MapSection>
            )}

            {row.entryCards.length > 0 && (
              <MapSection title="Sebagai Kepala Keluarga di Entry Data" count={row.entryCards.length}>
                {row.entryCards.map((card) => {
                  const entry = model.entriesById.get(card.entry_id)
                  const officer = entry ? model.officersById.get(entry.officer_id) : undefined
                  return (
                    <div key={card.id} style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '10px', marginBottom: '8px', background: '#fcfdff' }}>
                      <div style={{ marginBottom: '6px' }}><MapChip tone="entry">Entry #{entry?.entry_number ?? '-'} · {entry?.entry_date ?? '-'}</MapChip> <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Petugas: {officer?.full_name ?? officer?.username ?? '-'}</span></div>
                      <MapFields>
                        <MapField label="No. KK" value={card.kk_number || '-'} />
                        <MapField label="Kepala Keluarga" value={card.kepala_keluarga || '-'} />
                        <MapField label="Alamat" value={card.address || '-'} />
                        <MapField label="Total Jiwa / Menetap / Jamban" value={`${PEMETAAN_DASH(card.total_jiwa)} / ${PEMETAAN_DASH(card.jiwa_menetap)} / ${PEMETAAN_DASH(card.jamban_count)}`} />
                        <MapField label="Wilayah" value={wilayahText(entry?.kelurahan_id, entry?.rw_id, entry?.rt_id)} />
                      </MapFields>
                    </div>
                  )
                })}
              </MapSection>
            )}

            {row.adultParticipants.length > 0 && (
              <MapSection title="Sebagai Peserta CKG & POSBINDU (Dewasa)" count={row.adultParticipants.length}>
                {row.adultParticipants.map((participant) => {
                  const pExams = (group?.exams ?? []).filter((ex) => ex.participant_id === participant.id)
                  return (
                    <div key={participant.id} style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '10px', marginBottom: '8px', background: '#fcfdff' }}>
                      <MapFields>
                        <MapField label="Nama" value={participant.full_name || '-'} />
                        <MapField label="No. KK" value={participant.kk_number || '-'} />
                        <MapField label="Tanggal Lahir / Umur" value={`${PEMETAAN_DASH(participant.birth_date)} (${mapAgeText(participant.birth_date, new Date().toISOString().slice(0, 10))})`} />
                        <MapField label="Jenis Kelamin" value={PEMETAAN_DASH(participant.gender)} />
                        <MapField label="Pendidikan / Pekerjaan" value={`${PEMETAAN_DASH(participant.education_level)} / ${PEMETAAN_DASH(participant.occupation)}`} />
                        <MapField label="Golongan Darah / HP" value={`${PEMETAAN_DASH(participant.blood_type)} / ${PEMETAAN_DASH(participant.phone)}`} />
                        <MapField label="Alamat" value={PEMETAAN_DASH(participant.address)} />
                        <MapField label="Posyandu / Wilayah" value={`${model.posyanduById.get(participant.posyandu_id)?.name ?? '-'} · ${participant.wilayah || '-'}`} />
                        <MapField label="Kelurahan / RW / RT" value={wilayahText(participant.kelurahan_id, participant.rw_id, participant.rt_id)} />
                      </MapFields>
                      {pExams.length > 0 && (
                        <div style={{ marginTop: '8px', overflowX: 'auto' }}>
                          <table className="data-table" style={{ fontSize: '12px' }}>
                            <thead><tr><th>Tanggal</th><th>Sasaran</th><th>BB</th><th>TB</th><th>TD</th><th>Gula</th><th>Kolesterol</th><th>Asam Urat</th><th>Merokok</th><th>Olahraga</th><th>Karies</th><th>Kacamata</th><th>Edukasi</th></tr></thead>
                            <tbody>
                              {pExams.map((exam) => (
                                <tr key={exam.id}>
                                  <td>{exam.exam_date || '-'}</td><td>{exam.patient_target || '-'}</td><td>{PEMETAAN_DASH(exam.weight_kg)}</td><td>{PEMETAAN_DASH(exam.height_cm)}</td>
                                  <td>{exam.bp_sistolik && exam.bp_diastolik ? `${exam.bp_sistolik}/${exam.bp_diastolik}` : '-'}</td>
                                  <td>{exam.blood_sugar_result ?? '-'}{exam.blood_sugar_type ? ` (${exam.blood_sugar_type})` : ''}</td>
                                  <td>{PEMETAAN_DASH(exam.cholesterol)}</td><td>{PEMETAAN_DASH(exam.uric_acid)}</td><td>{PEMETAAN_DASH(exam.smoking_status)}</td>
                                  <td>{PEMETAAN_DASH(exam.exercise)}</td><td>{PEMETAAN_DASH(exam.dental_caries)}{exam.caries_count ? ` (${exam.caries_count})` : ''}</td>
                                  <td>{PEMETAAN_DASH(exam.uses_glasses)}</td><td>{PEMETAAN_DASH(exam.education_given)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })}
              </MapSection>
            )}

            {row.parents.length > 0 && (
              <MapSection title="Sebagai Orang Tua di CKG & POSYANDU" count={row.parents.length}>
                {row.parents.map((parent) => {
                  const kids = (group?.children ?? []).filter((c) => c.parent_id === parent.id)
                  return (
                    <div key={parent.id} style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '10px', marginBottom: '8px', background: '#fcfdff' }}>
                      <MapFields>
                        <MapField label="Nama Orang Tua" value={parent.full_name || '-'} />
                        <MapField label="No. KK" value={parent.kk_number || '-'} />
                        <MapField label="No. HP" value={parent.phone || '-'} />
                        <MapField label="Alamat" value={parent.address || '-'} />
                      </MapFields>
                      <div style={{ marginTop: '8px', fontSize: '12.5px' }}>
                        <strong>Anak terkait ({kids.length}):</strong>
                        {kids.length === 0 && <span style={{ color: 'var(--muted)' }}> belum ada data anak</span>}
                        <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                          {kids.map((child) => {
                            const cVisits = (group?.visits ?? []).filter((v) => v.child_id === child.id)
                            return <li key={child.id}><strong>{child.full_name || '-'}</strong> · NIK {child.nik || '-'} · {mapAgeText(child.birth_date, new Date().toISOString().slice(0, 10))} · {cVisits.length} kunjungan</li>
                          })}
                        </ul>
                      </div>
                    </div>
                  )
                })}
              </MapSection>
            )}

            {row.children.length > 0 && (
              <MapSection title="Sebagai Anak di CKG & POSYANDU" count={row.children.length}>
                {row.children.map((child) => {
                  const parent = child.parent_id ? model.parentsById.get(child.parent_id) : undefined
                  const cVisits = (group?.visits ?? []).filter((v) => v.child_id === child.id)
                  return (
                    <div key={child.id} style={{ border: '1px solid var(--line)', borderRadius: '8px', padding: '10px', marginBottom: '8px', background: '#fcfdff' }}>
                      <MapFields>
                        <MapField label="Nama Anak" value={child.full_name || '-'} />
                        <MapField label="Tanggal Lahir / Umur" value={`${PEMETAAN_DASH(child.birth_date)} (${mapAgeText(child.birth_date, new Date().toISOString().slice(0, 10))})`} />
                        <MapField label="Jenis Kelamin" value={PEMETAAN_DASH(child.gender)} />
                        <MapField label="Anak-ke / Usia Hamil (minggu)" value={`${PEMETAAN_DASH(child.child_order)} / ${PEMETAAN_DASH(child.pregnancy_age)}`} />
                        <MapField label="Berat / Panjang / Lingkar Kepala Lahir" value={`${PEMETAAN_DASH(child.birth_weight_kg)} kg / ${PEMETAAN_DASH(child.birth_length_cm)} cm / ${PEMETAAN_DASH(child.birth_head_circ_cm)} cm`} />
                        <MapField label="KIA / KIA Bayi Kecil / IMD" value={`${PEMETAAN_DASH(child.kia)} / ${PEMETAAN_DASH(child.kia_small_baby)} / ${PEMETAAN_DASH(child.imd)}`} />
                        <MapField label="Orang Tua / No. KK" value={`${parent?.full_name || '-'} (${parent?.nik || '-'}) · KK ${parent?.kk_number || '-'}`} />
                        <MapField label="HP Orang Tua / Alamat" value={`${parent?.phone || '-'} · ${parent?.address || '-'}`} />
                      </MapFields>
                      {cVisits.length > 0 && (
                        <div style={{ marginTop: '8px', overflowX: 'auto' }}>
                          <table className="data-table" style={{ fontSize: '12px' }}>
                            <thead><tr><th>Tanggal</th><th>Status</th><th>Posyandu</th><th>TB/PB</th><th>BB</th><th>LiLA</th><th>Lingkar Kepala</th><th>Vit A</th><th>Imunisasi</th><th>Karies</th><th>Daya Dengar</th><th>Daya Lihat</th><th>Batuk (TB)</th></tr></thead>
                            <tbody>
                              {cVisits.map((visit) => (
                                <tr key={visit.id}>
                                  <td>{visit.exam_date || '-'}</td><td>{visit.status === 'draft' ? 'DRAFT' : 'FINAL'}</td><td>{model.posyanduById.get(visit.posyandu_id)?.name ?? '-'}</td>
                                  <td>{PEMETAAN_DASH(visit.body_length_cm)}</td><td>{PEMETAAN_DASH(visit.weight_kg)}</td><td>{PEMETAAN_DASH(visit.arm_cm)}</td><td>{PEMETAAN_DASH(visit.head_circ_cm)}</td>
                                  <td>{PEMETAAN_DASH(visit.vitamin_a)}</td><td>{PEMETAAN_DASH(ckgNumText(visit.immunization))}</td><td>{PEMETAAN_DASH(visit.caries_count)}</td>
                                  <td>{PEMETAAN_DASH(visit.hearing_ability)}</td><td>{PEMETAAN_DASH(visit.vision_ability)}</td><td>{PEMETAAN_DASH(visit.cough_status)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )
                })}
              </MapSection>
            )}
          </div>
        </div>
      )
    })()}
  </section>
}

// ==================== Backup & Restore Data ====================

// 12 tabel yang disertakan fitur Backup Data — Restore memakai daftar yang sama.
const BACKUP_TABLES = [
  'kelurahan', 'rw', 'rt', 'entries', 'family_cards', 'questionnaire_responses',
  'locations', 'water_quality_tests', 'air_quality_tests', 'food_inspection_results',
  'group_tpp', 'profiles',
] as const

type RestorePayload = { exportedAt?: string; tables: Record<string, any[]> }

// Urutan MENGHAPUS saat restore: anak sebelum induk supaya tidak kena batasan
// RESTRICT / NO ACTION. 'profiles' mendahului wilayah karena profil mereferensikan
// kelurahan/rw/rt — tetapi baris profil milik sendiri TIDAK pernah dihapus,
// karena tanpa profil sendiri seluruh kebijakan RLS menolak sesi yang sedang jalan.
const RESTORE_DELETE_ORDER = [
  'questionnaire_responses', 'family_cards', 'water_quality_tests', 'air_quality_tests',
  'food_inspection_results', 'entries', 'locations', 'profiles', 'group_tpp', 'rt', 'rw', 'kelurahan',
]

// Urutan MENYISIPKAN: induk sebelum anak sesuai foreign key database.
const RESTORE_INSERT_ORDER = [
  'kelurahan', 'rw', 'rt', 'group_tpp', 'locations', 'profiles', 'entries',
  'family_cards', 'questionnaire_responses', 'water_quality_tests', 'air_quality_tests',
  'food_inspection_results',
]

// Kolom NOT NULL tanpa default — wajib terisi di file agar insert tidak gagal.
const RESTORE_REQUIRED: Record<string, string[]> = {
  kelurahan: ['code', 'name'],
  rw: ['kelurahan_id', 'number'],
  rt: ['rw_id', 'number'],
  entries: ['entry_number', 'officer_id', 'kelurahan_id', 'rw_id', 'rt_id', 'created_by'],
  family_cards: ['entry_id', 'kk_sequence', 'kk_number'],
  questionnaire_responses: ['family_card_id', 'pillar', 'question_code', 'answer'],
  locations: ['name'],
  water_quality_tests: ['test_date'],
  air_quality_tests: ['test_date', 'temperature_unit'],
  food_inspection_results: ['entry_number', 'officer_id'],
  group_tpp: ['name'],
  profiles: ['nik', 'phone', 'full_name', 'username'],
}

// Foreign key yang DITEGAKKAN database — divalidasi sebelum data disentuh.
// Baris dengan nilai null pada kolom opsional dilewati.
const RESTORE_FK: Record<string, { col: string; table: string }[]> = {
  rw: [{ col: 'kelurahan_id', table: 'kelurahan' }],
  rt: [{ col: 'rw_id', table: 'rw' }],
  locations: [
    { col: 'kelurahan_id', table: 'kelurahan' },
    { col: 'rw_id', table: 'rw' },
    { col: 'rt_id', table: 'rt' },
  ],
  profiles: [
    { col: 'kelurahan_id', table: 'kelurahan' },
    { col: 'rw_id', table: 'rw' },
    { col: 'rt_id', table: 'rt' },
  ],
  entries: [
    { col: 'officer_id', table: 'profiles' },
    { col: 'created_by', table: 'profiles' },
  ],
  family_cards: [{ col: 'entry_id', table: 'entries' }],
  questionnaire_responses: [{ col: 'family_card_id', table: 'family_cards' }],
  water_quality_tests: [
    { col: 'location_id', table: 'locations' },
    { col: 'officer_id', table: 'profiles' },
  ],
  air_quality_tests: [
    { col: 'location_id', table: 'locations' },
    { col: 'officer_id', table: 'profiles' },
  ],
  food_inspection_results: [
    { col: 'jenis_tpp_id', table: 'group_tpp' },
    { col: 'kelurahan_id', table: 'kelurahan' },
    { col: 'rw_id', table: 'rw' },
    { col: 'rt_id', table: 'rt' },
    { col: 'officer_id', table: 'profiles' },
  ],
}

// Periksa isi file backup SEBELUM menyentuh database. Mengembalikan daftar
// masalah; daftar kosong berarti file aman dijalankan. Tujuannya: file rusak
// harus gagal di tahap ini (data belum berubah), bukan gagal di tengah proses.
function validateRestorePayload(payload: RestorePayload, myUid: string): string[] {
  const tables = payload?.tables
  if (!tables || typeof tables !== 'object' || Array.isArray(tables)) {
    return ['File tidak berisi objek "tables" — format file bukan hasil fitur Backup Data.']
  }
  const missing = BACKUP_TABLES.filter(table => !Array.isArray(tables[table]))
  if (missing.length > 0) {
    return [`File tidak lengkap — tabel tidak ada: ${missing.join(', ')}. Fitur backup menyimpan 12 tabel, jadi buat file backup baru lalu coba lagi.`]
  }

  const errors: string[] = []
  const ids: Record<string, Set<string>> = {}

  // 1) Tiap baris wajib punya id unik, dan kolom NOT NULL harus terisi.
  for (const table of BACKUP_TABLES) {
    const rows = tables[table]
    const set = new Set<string>()
    let notObject = 0
    let noId = 0
    const emptyCols: Record<string, number> = {}
    for (const row of rows) {
      if (!row || typeof row !== 'object') { notObject += 1; continue }
      if (typeof row.id !== 'string' || row.id === '') { noId += 1; continue }
      set.add(row.id)
      for (const col of RESTORE_REQUIRED[table] ?? []) {
        if (row[col] === null || row[col] === undefined) emptyCols[col] = (emptyCols[col] ?? 0) + 1
      }
    }
    ids[table] = set
    const validRows = rows.length - notObject - noId
    const duplicates = validRows - set.size
    if (notObject > 0) errors.push(`${table}: ${notObject} baris bukan objek.`)
    if (noId > 0) errors.push(`${table}: ${noId} baris tanpa id.`)
    if (duplicates > 0) errors.push(`${table}: ${duplicates} id duplikat.`)
    for (const [col, count] of Object.entries(emptyCols)) {
      errors.push(`${table}.${col} kosong di ${count} baris.`)
    }
  }

  // 2) Setiap foreign key harus menemukan baris induknya di dalam file.
  for (const [table, fks] of Object.entries(RESTORE_FK)) {
    const rows = tables[table] ?? []
    for (const fk of fks) {
      let broken = 0
      for (const row of rows) {
        const value = row?.[fk.col]
        if (value === null || value === undefined || value === '') continue
        if (!ids[fk.table]?.has(value)) broken += 1
      }
      if (broken > 0) errors.push(`${table}.${fk.col}: ${broken} baris merujuk ${fk.table} yang tidak ada di file.`)
    }
  }

  // 3) Profil milik pemulih wajib ikut terbackup — baris itu yang menjaga sesi
  //    tetap punya hak akses selama proses restore berjalan.
  if (myUid && !ids['profiles']?.has(myUid)) {
    errors.push('Profil Anda sendiri tidak ada di file backup — restore dibatalkan agar akun yang sedang dipakai tidak kehilangan hak akses.')
  }

  return errors
}

function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function SettingsPage({ profile }: { profile?: UserProfile | null }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState(false)
  const [backingUp, setBackingUp] = useState(false)
  const [backupNote, setBackupNote] = useState('')
  const [backupProgress, setBackupProgress] = useState({ done: 0, total: 0, table: '' })
  const [restorePayload, setRestorePayload] = useState<RestorePayload | null>(null)
  const [restoreFileName, setRestoreFileName] = useState('')
  const [restoreError, setRestoreError] = useState('')
  const [restoring, setRestoring] = useState(false)
  const [restoreNote, setRestoreNote] = useState('')
  const [restoreProgress, setRestoreProgress] = useState({ done: 0, total: 0, label: '' })
  const [snapshotFirst, setSnapshotFirst] = useState(true)
  const restoreInputRef = useRef<HTMLInputElement | null>(null)
  const isSuperAdmin = profile?.role === 'super_admin'

  // Ambil seluruh tabel sebagai payload backup. Dipakai oleh tombol Backup
  // Data maupun cadangan otomatis yang berjalan sebelum restore.
  async function buildBackupPayload(
    onTable: (table: string, done: number, total: number) => void,
  ): Promise<{ payload: RestorePayload; counts: string[]; errors: string[] }> {
    const payload: RestorePayload = { exportedAt: new Date().toISOString(), tables: {} }
    const counts: string[] = []
    const errors: string[] = []
    let done = 0
    for (const table of BACKUP_TABLES) {
      onTable(table, done, BACKUP_TABLES.length)
      try {
        const rows = await fetchAllRows(table, '*')
        payload.tables[table] = rows
        counts.push(`${table} (${rows.length})`)
      } catch (err) {
        errors.push(`${table}: ${err instanceof Error ? err.message : 'gagal'}`)
      }
      done += 1
      onTable(table, done, BACKUP_TABLES.length)
    }
    return { payload, counts, errors }
  }

  // Backup data: unduh seluruh tabel utama sebagai 1 file JSON (khusus super_admin).
  async function backupData() {
    if (!isSuperAdmin || backingUp) return
    if (!supabase) { window.alert('Supabase belum dikonfigurasi.'); return }
    setBackingUp(true)
    setBackupNote('')
    setBackupProgress({ done: 0, total: BACKUP_TABLES.length, table: BACKUP_TABLES[0] })
    const { payload, counts, errors } = await buildBackupPayload((table, done, total) =>
      setBackupProgress({ done, total, table }))
    try {
      downloadJson(payload, `backup_sigesit_${new Date().toISOString().slice(0, 10)}.json`)
      setBackupNote(errors.length === 0 ? `Backup selesai: ${counts.join(', ')}` : `Selesai dengan error — ${errors.join('; ')}`)
    } catch (err) {
      setBackupNote(`Gagal membuat file backup: ${err instanceof Error ? err.message : 'unknown'}`)
    } finally {
      setBackingUp(false)
      setBackupProgress({ done: 0, total: 0, table: '' })
    }
  }

  // Baca & validasi file pilihan user. Belum ada data yang disentuh di tahap ini —
  // file rusak akan ditolak di sini dengan daftar masalah yang jelas.
  async function handleRestoreFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target
    const file = input.files?.[0]
    input.value = '' // file yang sama tetap boleh dipilih ulang
    if (!file) return
    setRestorePayload(null)
    setRestoreFileName('')
    setRestoreError('')
    setRestoreNote('')
    if (file.size > 200 * 1024 * 1024) {
      setRestoreError('Ukuran file melebihi 200 MB — file ini bukan hasil fitur Backup Data.')
      return
    }
    let parsed: RestorePayload
    try {
      parsed = JSON.parse(await file.text()) as RestorePayload
    } catch {
      setRestoreError('File bukan JSON yang valid.')
      return
    }
    const problems = validateRestorePayload(parsed, profile?.id ?? '')
    if (problems.length > 0) {
      const shown = problems.slice(0, 10).map(problem => `• ${problem}`)
      const more = problems.length > 10 ? `\n• …dan ${problems.length - 10} masalah lainnya` : ''
      setRestoreError(`File gagal divalidasi — tidak ada data yang diubah:\n${shown.join('\n')}${more}`)
      return
    }
    setRestorePayload(parsed)
    setRestoreFileName(file.name)
  }

  // Restore: hapus seluruh baris 12 tabel lalu isi ulang dari file, berurutan
  // sesuai foreign key. Profil milik sendiri tidak dihapus agar sesi tetap punya
  // hak akses — baris itu justru diperbarui dari file lewat upsert.
  async function runRestore() {
    if (!supabase || !restorePayload || restoring || backingUp || !profile) return
    const db = supabase // dipakai di dalam closure, jadi ditahan di variabel lokal
    const tables = restorePayload.tables
    const totalRows = BACKUP_TABLES.reduce((sum, table) => sum + (tables[table]?.length ?? 0), 0)
    const confirmMessage = [
      `Restore data dari "${restoreFileName}"?`,
      '',
      `• ${totalRows.toLocaleString('id-ID')} baris akan disisipkan ke 12 tabel.`,
      '• SELURUH data 12 tabel saat ini akan dihapus dan diganti isi file.',
      '• Proses memakan waktu 1–3 menit, jangan tutup halaman.',
      snapshotFirst
        ? '• Cadangan data saat ini diunduh lebih dulu sebagai jaring pengaman.'
        : '• PERINGATAN: cadangan otomatis dinonaktifkan — tidak ada file pengaman.',
      '',
      'Lanjutkan?',
    ].join('\n')
    if (!window.confirm(confirmMessage)) return

    setRestoring(true)
    setRestoreNote('')
    const totalUnits = RESTORE_DELETE_ORDER.length + totalRows
    let done = 0
    const progress = (label: string, add = 0) => {
      done += add
      setRestoreProgress({ done, total: totalUnits, label })
    }

    try {
      // 0) Cadangan otomatis — satu-satunya jaring pengaman bila proses gagal di tengah.
      if (snapshotFirst) {
        progress('Mengunduh cadangan data saat ini…')
        const snapshot = await buildBackupPayload((table, step, total) =>
          setRestoreProgress({ done, total: totalUnits, label: `Cadangan dulu: ${table} (${step}/${total})` }))
        if (snapshot.errors.length > 0) {
          throw new Error(`cadangan awal gagal — ${snapshot.errors.join('; ')}`)
        }
        downloadJson(snapshot.payload, `backup_sebelum_restore_${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
      }

      // 1) Fase hapus — urutan FK, profil sendiri dikecualikan.
      for (const table of RESTORE_DELETE_ORDER) {
        const rows = tables[table] ?? []
        progress(`Menghapus ${table} (${rows.length.toLocaleString('id-ID')} baris)…`)
        let query = db.from(table).delete().not('id', 'is', 'null')
        if (table === 'profiles') query = query.neq('id', profile.id)
        const { error } = await query
        if (error) throw new Error(`fase hapus — ${table}: ${error.message}`)
        if (table === 'profiles') {
          // Rujuk profil sendiri ke null supaya penghapusan kelurahan/rw/rt tidak
          // terblokir FK; nilainya dikembalikan oleh upsert pada fase sisip.
          const { error: refErr } = await db
            .from('profiles')
            .update({ kelurahan_id: null, rw_id: null, rt_id: null } as never)
            .eq('id', profile.id)
          if (refErr) throw new Error(`fase hapus — profil sendiri: ${refErr.message}`)
        }
        progress(`Menghapus ${table} selesai`, 1)
      }

      // 2) Fase sisip — per batch besar agar cepat, tapi tetap di bawah batas
      //    ukuran permintaan HTTP (±1 MB) agar tidak ditolak proxy.
      for (const table of RESTORE_INSERT_ORDER) {
        const rows = (tables[table] ?? []) as Record<string, unknown>[]
        let sent = 0
        let batch: Record<string, unknown>[] = []
        let bytes = 0
        const flush = async () => {
          if (batch.length === 0) return
          const chunk = batch
          batch = []
          bytes = 0
          const { error } = table === 'profiles'
            ? await db.from(table).upsert(chunk as never, { onConflict: 'id' })
            : await db.from(table).insert(chunk as never)
          if (error) {
            throw new Error(`fase sisip — ${table} (baris ${sent + 1}–${sent + chunk.length}): ${error.message}`)
          }
          sent += chunk.length
          progress(`Menyisipkan ${table} — ${sent.toLocaleString('id-ID')}/${rows.length.toLocaleString('id-ID')}`, chunk.length)
        }
        for (const row of rows) {
          const size = JSON.stringify(row).length + 1
          if (batch.length >= 1000 || (bytes + size) > 400_000) await flush()
          batch.push(row)
          bytes += size
        }
        await flush()
        if (rows.length === 0) progress(`Menyisipkan ${table} — tidak ada baris di file`)
      }

      // 3) Verifikasi: cocokkan jumlah baris tiap tabel dengan isi file.
      const mismatch: string[] = []
      for (const table of BACKUP_TABLES) {
        const { count, error } = await db.from(table).select('id', { count: 'exact', head: true })
        const expected = tables[table]?.length ?? 0
        if (error) mismatch.push(`${table} tak terbaca (${error.message})`)
        else if (count !== expected) mismatch.push(`${table} ${count ?? 0}/${expected}`)
      }
      setRestorePayload(null)
      setRestoreFileName('')
      setRestoreNote(mismatch.length === 0
        ? `Restore selesai — ${totalRows.toLocaleString('id-ID')} baris di 12 tabel berhasil dipulihkan. Muat ulang halaman (F5) untuk menampilkan data terbaru.`
        : `Restore selesai dengan selisih jumlah baris: ${mismatch.join('; ')}. Periksa kembali file backup Anda.`)
    } catch (err) {
      setRestoreNote(`Gagal: ${err instanceof Error ? err.message : 'unknown'}. Proses berhenti di tengah — jalankan Restore sekali lagi dengan ${snapshotFirst ? 'file cadangan yang baru saja diunduh' : 'file backup Anda'} (restore selalu aman diulang karena selalu dimulai dari menghapus).`)
    } finally {
      setRestoring(false)
      setRestoreProgress({ done: 0, total: 0, label: '' })
    }
  }

  const backupPercent = backupProgress.total > 0 ? Math.round((backupProgress.done / backupProgress.total) * 100) : (backingUp ? 0 : 100)
  const restorePercent = restoreProgress.total > 0 ? Math.min(100, Math.round((restoreProgress.done / restoreProgress.total) * 100)) : 0

  useEffect(() => {
    setSettings(loadSettings())
  }, [])

  function handleSave() {
    setSubmitting(true)
    setSuccess(false)
    saveSettings(settings)
    // Apply settings immediately
    const theme = getThemeById(settings.theme)
    document.documentElement.style.setProperty('--forest', theme.colors.primary)
    document.documentElement.style.setProperty('--teal', theme.colors.primaryLight)
    document.documentElement.style.setProperty('--mint', theme.colors.primaryBg)
    document.documentElement.style.setProperty('--ink', theme.colors.text)
    document.documentElement.style.setProperty('--muted', theme.colors.textSecondary)
    document.documentElement.style.setProperty('--line', theme.colors.border)
    document.documentElement.style.setProperty('--paper', theme.colors.surface)
    document.documentElement.style.fontFamily = settings.fontFamily
    setSuccess(true)
    setSubmitting(false)
    setTimeout(() => setSuccess(false), 3000)
  }

  return (
    <section className="module-page">
      <header className="module-header">
        <div>
          <h2>Pengaturan</h2>
          <p>Ubah tampilan, bahasa, dan preferensi aplikasi.</p>
        </div>
      </header>

      <form className="form-card" onSubmit={(e) => { e.preventDefault(); handleSave() }}>
        {success && <div className="form-success">Pengaturan berhasil disimpan!</div>}

        <label>
          Tema
          <select
            value={settings.theme}
            onChange={(e) => setSettings({ ...settings, theme: e.target.value as ThemeId })}
          >
            {themes.map(theme => (
              <option key={theme.id} value={theme.id}>{theme.name}</option>
            ))}
          </select>
        </label>

        <label>
          Jenis Huruf
          <select
            value={settings.fontFamily}
            onChange={(e) => setSettings({ ...settings, fontFamily: e.target.value })}
          >
            <option value="Inter">Inter</option>
            <option value="Roboto">Roboto</option>
            <option value="Open Sans">Open Sans</option>
            <option value="Lato">Lato</option>
            <option value="Poppins">Poppins</option>
          </select>
        </label>

        <label>
          Bahasa
          <select
            value={settings.language}
            onChange={(e) => setSettings({ ...settings, language: e.target.value as Language })}
          >
            <option value="id">Bahasa Indonesia</option>
            <option value="en">English</option>
            <option value="su">Bahasa Sunda</option>
          </select>
        </label>

        <div className="form-actions">
          <button className="primary" disabled={submitting} type="submit">
            {submitting ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      {isSuperAdmin && (
        <>
          <div className="form-card" style={{ marginTop: '24px' }}>
            <h3 style={{ marginBottom: '6px' }}>Backup Data</h3>
            <p style={{ color: 'var(--muted)', fontSize: '14px', marginBottom: '12px' }}>
              Unduh salinan seluruh data (wilayah, entry, kartu keluarga, kuesioner, lokasi, uji air, uji udara,
              pangan, group TPP, dan pengguna) dalam 1 file <strong>JSON</strong> sebagai backup.
            </p>
            <button className="primary" disabled={backingUp || restoring} onClick={() => void backupData()} type="button">
              {backingUp ? 'Membackup…' : 'Backup Data (Unduh JSON)'}
            </button>
            {backingUp && (
              <div style={{ marginTop: '14px' }} aria-live="polite">
                <div style={{ height: '12px', borderRadius: '8px', background: 'var(--line, #e5e7eb)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${backupPercent}%`, background: 'linear-gradient(90deg, #2e7d5b, #4caf7d)', transition: 'width 250ms ease' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '13px', color: 'var(--muted)' }}>
                  <span>{backupProgress.done}/{backupProgress.total} tabel — {backupProgress.table}</span>
                  <strong>{backupPercent}%</strong>
                </div>
              </div>
            )}
            {backupNote && <p style={{ marginTop: '10px', fontSize: '13px', color: backupNote.startsWith('Gagal') || backupNote.includes('error') ? '#c0392b' : 'var(--muted)' }}>{backupNote}</p>}
          </div>

          <div className="form-card" style={{ marginTop: '24px' }}>
            <h3 style={{ marginBottom: '6px' }}>Restore Data</h3>
            <p style={{ color: 'var(--muted)', fontSize: '14px', marginBottom: '12px' }}>
              Kembalikan seluruh data dari file <strong>JSON</strong> hasil Backup Data.
              Data saat ini di 12 tabel akan <strong>ditimpa</strong> oleh isi file.
              File diperiksa dulu sampai tuntas — bila tidak valid, tidak ada data yang disentuh.
            </p>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleRestoreFile(e)}
              style={{ display: 'none' }}
            />
            <button
              className="primary"
              disabled={restoring || backingUp}
              onClick={() => restoreInputRef.current?.click()}
              type="button"
            >
              {restoring ? 'Restore berjalan…' : 'Pilih File Backup…'}
            </button>

            {restoreError && (
              <p style={{ marginTop: '10px', fontSize: '13px', color: '#c0392b', whiteSpace: 'pre-line' }}>{restoreError}</p>
            )}

            {restorePayload && !restoring && (
              <div style={{ marginTop: '14px', border: '1px solid var(--line, #e5e7eb)', borderRadius: '10px', padding: '14px', background: 'rgba(179, 82, 31, 0.05)' }}>
                <div style={{ fontWeight: 600, fontSize: 14, wordBreak: 'break-all' }}>{restoreFileName}</div>
                <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: '2px' }}>
                  Diekspor {restorePayload.exportedAt ? new Date(restorePayload.exportedAt).toLocaleString('id-ID') : '—'} •{' '}
                  {BACKUP_TABLES.reduce((sum, table) => sum + (restorePayload.tables[table]?.length ?? 0), 0).toLocaleString('id-ID')} baris
                </div>
                <ul style={{ margin: '8px 0 0', paddingLeft: '18px', fontSize: 13, color: 'var(--muted)', columns: 2 }}>
                  {BACKUP_TABLES.map(table => (
                    <li key={table}>{table}: {(restorePayload.tables[table]?.length ?? 0).toLocaleString('id-ID')}</li>
                  ))}
                </ul>
                <p style={{ marginTop: '10px', fontSize: '13px', color: '#b3521f', fontWeight: 600 }}>
                  ⚠ Peringatan: seluruh data 12 tabel saat ini akan dihapus dan diganti isi file ini.
                </p>
                <label style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', fontSize: 13, margin: '8px 0 12px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={snapshotFirst}
                    onChange={(e) => setSnapshotFirst(e.target.checked)}
                    style={{ marginTop: 2 }}
                  />
                  <span>Unduh cadangan data saat ini sebelum restore (disarankan — jaring pengaman bila proses gagal di tengah)</span>
                </label>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    className="primary"
                    style={{ background: '#b3521f' }}
                    onClick={() => void runRestore()}
                    type="button"
                  >
                    Timpa &amp; Restore Sekarang
                  </button>
                  <button onClick={() => { setRestorePayload(null); setRestoreFileName(''); }} type="button">Batal</button>
                </div>
              </div>
            )}

            {restoring && (
              <div style={{ marginTop: '14px' }} aria-live="polite">
                <div style={{ height: '12px', borderRadius: '8px', background: 'var(--line, #e5e7eb)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${restorePercent}%`, background: 'linear-gradient(90deg, #b3521f, #e07b39)', transition: 'width 250ms ease' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', marginTop: '6px', fontSize: '13px', color: 'var(--muted)' }}>
                  <span style={{ wordBreak: 'break-word' }}>{restoreProgress.label}</span>
                  <strong>{restorePercent}%</strong>
                </div>
              </div>
            )}

            {restoreNote && (
              <p style={{ marginTop: '10px', fontSize: '13px', color: restoreNote.startsWith('Gagal') ? '#c0392b' : restoreNote.includes('selisih') ? '#b3521f' : 'var(--muted)' }}>
                {restoreNote}
              </p>
            )}
          </div>
        </>
      )}
    </section>
  )
}

const ABJ_SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/1ZJb9b0UevSdfhxtfBOYOyZbWQs9Knj7P1BkTXL7Fn9g/export?format=csv&gid=857836883'

type AbjReport = {
  tanggal: string
  dateMs: number
  kelurahan: string
  rw: string
  diperiksa: number
  positif: number
  negatif: number
  abj: number
  pelapor: string
  lokasiJentik: string
  wa: string
}

type DateRange = [number | null, number | null]

function dateRangeMs(start: string, end: string): DateRange {
  return [
    start ? new Date(`${start}T00:00:00`).getTime() : null,
    end ? new Date(`${end}T00:00:00`).getTime() : null,
  ]
}

function inDateRange(dateMs: number, range: DateRange): boolean {
  const [startMs, endMs] = range
  if (startMs !== null && dateMs < startMs) return false
  if (endMs !== null && dateMs > endMs) return false
  return true
}

// Default filter tanggal: tgl awal = tanggal 1 bulan berjalan, tgl akhir = hari ini (waktu lokal).
function toLocalISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function defaultFilterStart(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
}

function defaultFilterEnd(): string {
  return toLocalISODate(new Date())
}

// Filter tanggal untuk string 'YYYY-MM-DD' (uji air/udara/pangan). Batas kosong = tanpa batas.
function inISODateRange(dateStr: string, start: string, end: string): boolean {
  if (start && dateStr < start) return false
  if (end && dateStr > end) return false
  return true
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else { inQuotes = false }
      } else {
        field += c
      }
    } else if (c === '"') {
      inQuotes = true
    } else if (c === ',') {
      row.push(field); field = ''
    } else if (c === '\n') {
      row.push(field); rows.push(row); row = []; field = ''
    } else if (c !== '\r') {
      field += c
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row) }
  return rows
}

function parseAbjRows(rows: string[][]): AbjReport[] {
  const reports: AbjReport[] = []
  for (const row of rows.slice(1)) {
    const tanggal = (row[1] ?? '').trim()
    const kelurahan = (row[2] ?? '').trim()
    if (!tanggal || !kelurahan) continue
    const date = new Date(tanggal.replace(/-/g, ' '))
    const valid = !Number.isNaN(date.getTime())
    const dateMs = valid ? new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() : 0
    const diperiksa = Number(row[4]) || 0
    const positif = Number(row[5]) || 0
    const negatif = Number(row[6]) || 0
    const abj = Number(row[8]) || (diperiksa > 0 ? (negatif / diperiksa) * 100 : 0)
    reports.push({
      tanggal: tanggal.replace(/-/g, ' '),
      dateMs,
      kelurahan: kelurahan.toUpperCase(),
      rw: (row[3] ?? '').trim(),
      diperiksa,
      positif,
      negatif,
      abj,
      pelapor: (row[9] ?? '').trim(),
      lokasiJentik: (row[10] ?? '').trim(),
      wa: (row[11] ?? '').trim(),
    })
  }
  return reports
}

// Notifikasi untuk tombol integrasi Google (Sheet maupun Form) saat mode demo.
// Fitur ini hanya tersedia di versi lengkap (akun asli), jadi akun demo diberi
// tahu lewat notifikasi, dan link-nya dicegah terbuka (preventDefault).
function notifyGoogleDemoOnly(kind: 'sheet' | 'form'): boolean {
  if (!isDemoSessionActive()) return false
  window.alert(kind === 'sheet'
    ? 'Google Sheet hanya tersedia di versi lengkap.\n\nAkun mode demo menampilkan data dummy dan tidak terhubung ke Google Sheet.'
    : 'Input laporan hanya tersedia di versi lengkap.\n\nAkun mode demo menampilkan data dummy dan tidak terhubung ke Google Form.')
  return true
}

function LaporanPage({ profile }: { profile?: UserProfile | null }) {
  const [reports, setReports] = useState<AbjReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterKelurahan, setFilterKelurahan] = useState('')
  const [filterStart, setFilterStart] = useState(defaultFilterStart)
  const [filterEnd, setFilterEnd] = useState(defaultFilterEnd)
  const [searchQuery, setSearchQuery] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      // Mode demo: pakai data dummy lokal, tanpa fetch ke Google Sheet asli.
      if (isDemoSessionActive()) {
        setReports(parseAbjRows(parseCsv(DEMO_ABJ_SHEET_CSV)))
      } else {
        const res = await fetch(ABJ_SHEET_CSV_URL)
        if (!res.ok) throw new Error(`Google Sheet merespons HTTP ${res.status}`)
        const text = await res.text()
        setReports(parseAbjRows(parseCsv(text)))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data laporan.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const kelurahanOptions = [...new Set(reports.map((r) => r.kelurahan))].sort((a, b) => a.localeCompare(b, 'id-ID'))

  const filtered = reports.filter((r) => {
    if (filterKelurahan && r.kelurahan !== filterKelurahan) return false
    if (!inDateRange(r.dateMs, dateRangeMs(filterStart, filterEnd))) return false
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      const jentikRw = q.trim().match(/^(rw|rt)\s*(\d+)$/)
      if (jentikRw) {
        const actual = extractRegionNumber(r.rw)
        return actual !== null && actual === Number.parseInt(jentikRw[2], 10)
      }
      if (!r.pelapor.toLowerCase().includes(q) && !r.rw.toLowerCase().includes(q) && !r.lokasiJentik.toLowerCase().includes(q)) return false
    }
    return true
  })

  const totalDiperiksa = filtered.reduce((sum, r) => sum + r.diperiksa, 0)
  const totalPositif = filtered.reduce((sum, r) => sum + r.positif, 0)
  const totalNegatif = filtered.reduce((sum, r) => sum + r.negatif, 0)
  const abjOverall = totalDiperiksa > 0 ? (totalNegatif / totalDiperiksa) * 100 : 0

  function exportExcel() {
    if (filtered.length === 0) {
      window.alert('Tidak ada data laporan untuk diexport.')
      return
    }
    const header = ['Tanggal', 'Kelurahan', 'RW', 'Rumah Diperiksa', 'Positif Jentik', 'Negatif Jentik', 'ABJ (%)', 'Pelapor', 'Lokasi Ditemukan Jentik', 'No WhatsApp']
    const rows = filtered.map((r) => [r.tanggal, r.kelurahan, r.rw, r.diperiksa, r.positif, r.negatif, Number(r.abj.toFixed(1)), r.pelapor, r.lokasiJentik, r.wa])
    const today = new Date().toISOString().slice(0, 10)
    exportToExcel({ fileName: `laporan_abj_${today}.xlsx`, sheetName: 'Laporan ABJ', header, rows })
  }

  return (
    <section className="module-page">
      <header className="module-header">
        <div>
          <h2>Laporan ABJ (Jentik)</h2>
          <p>Rekap laporan pemeriksaan jentik berkader, terintegrasi dari Google Sheet.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {profile?.role === 'super_admin' && (
            <a
              className="secondary"
              href="https://docs.google.com/spreadsheets/d/1ZJb9b0UevSdfhxtfBOYOyZbWQs9Knj7P1BkTXL7Fn9g"
              onClick={(event) => { if (notifyGoogleDemoOnly('sheet')) event.preventDefault() }}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: 'none' }}
            >Buka Google Sheet</a>
          )}
          <a
            className="primary"
            href="https://docs.google.com/forms/d/e/1FAIpQLSeOVoTsAL6lH3U1Wvo6YZ5HqvI0GYNrfYFuOapng4YBML3ALw/viewform?pli=1"
            onClick={(event) => { if (notifyGoogleDemoOnly('form')) event.preventDefault() }}
            target="_blank"
            rel="noreferrer"
            style={{ textDecoration: 'none' }}
          >Input Laporan Jentik</a>
          <button className="secondary" onClick={() => void load()} type="button">Muat Ulang</button>
        </div>
      </header>

      {error && <div className="form-error" style={{ marginBottom: '16px' }}>{error}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <span className="stat-icon teal">📊</span>
          <div>
            <p>Total Laporan</p>
            <strong>{loading ? '…' : filtered.length}</strong>
            <small>Baris laporan tersaring</small>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon green">🏠</span>
          <div>
            <p>Rumah Diperiksa</p>
            <strong>{loading ? '…' : totalDiperiksa}</strong>
            <small>Total rumah diperiksa</small>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon coral"><img src="/Aset/jentik.svg" alt="Jentik nyamuk" style={{ width: '30px', height: '30px', objectFit: 'contain' }} /></span>
          <div>
            <p>Positif Jentik</p>
            <strong>{loading ? '…' : totalPositif}</strong>
            <small>Rumah ditemukan jentik</small>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon green">✅</span>
          <div>
            <p>Negatif Jentik</p>
            <strong>{loading ? '…' : totalNegatif}</strong>
            <small>Rumah bebas jentik (negatif)</small>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon gold">%</span>
          <div>
            <p>ABJ Keseluruhan</p>
            <strong>{loading ? '…' : `${abjOverall.toFixed(1)}%`}</strong>
            <small>Negatif jentik / diperiksa</small>
          </div>
        </article>
      </div>

      <div className="form-section" style={{ padding: '16px', marginBottom: '20px' }}>
        <div className="filter-grid cols-4" style={{ gap: '16px', margin: 0 }}>
          <label>Filter Kelurahan
            <select value={filterKelurahan} onChange={(e) => setFilterKelurahan(e.target.value)}>
              <option value="">Semua Kelurahan</option>
              {kelurahanOptions.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
          <label>Tanggal Mulai
            <input type="date" value={filterStart} onChange={(e) => setFilterStart(e.target.value)} />
          </label>
          <label>Tanggal Akhir
            <input type="date" value={filterEnd} onChange={(e) => setFilterEnd(e.target.value)} min={filterStart || undefined} />
          </label>
          <label>Pencarian
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Cari pelapor, RW, atau lokasi jentik..." />
          </label>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap' }}>
          <button className="secondary" onClick={() => { setFilterKelurahan(''); setFilterStart(defaultFilterStart()); setFilterEnd(defaultFilterEnd()); setSearchQuery('') }} type="button">Reset Filter</button>
          <span style={{ color: 'var(--muted)', fontSize: '13px' }}>Menampilkan {filtered.length} dari {reports.length} laporan · Periode {filterStart || '-'} s/d {filterEnd || '-'}</span>
        </div>
      </div>

      {loading ? <div className="empty-state"><span>📊</span><h2>Memuat data laporan…</h2></div> : filtered.length === 0 ? <div className="empty-state"><span>📊</span><h2>Tidak ada data laporan</h2><p>Ubah filter atau muat ulang data dari Google Sheet.</p></div> : (
        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '50px' }}>No</th>
                <th>Tanggal</th>
                <th>Kelurahan</th>
                <th>RW</th>
                <th>Rumah Diperiksa</th>
                <th>Positif Jentik</th>
                <th>Negatif Jentik</th>
                <th>ABJ (%)</th>
                <th>Pelapor</th>
                <th>Lokasi Ditemukan Jentik</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, index) => (
                <tr key={`${r.tanggal}-${r.pelapor}-${index}`}>
                  <td style={{ textAlign: 'center', fontWeight: '600' }}>{index + 1}</td>
                  <td>{r.tanggal}</td>
                  <td>{r.kelurahan}</td>
                  <td style={{ textAlign: 'center' }}>{r.rw}</td>
                  <td style={{ textAlign: 'center' }}>{r.diperiksa}</td>
                  <td style={{ textAlign: 'center' }}>{r.positif}</td>
                  <td style={{ textAlign: 'center' }}>{r.negatif}</td>
                  <td style={{ textAlign: 'center', fontWeight: '600' }}>{r.abj.toFixed(1)}</td>
                  <td>{r.pelapor}</td>
                  <td>{r.lokasiJentik || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="form-actions" style={{ marginTop: '16px' }}>
          <button className="primary" onClick={exportExcel} type="button">Export Excel</button>
        </div>
      )}
    </section>
  )
}

const DBD_SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/1r3f7iJhjFaXHR3079dPg_xRPdBetzsskf09yfmDVZrs/export?format=csv&gid=712907827'

type DbdReport = {
  dateMs: number
  tanggalSakit: string
  nama: string
  nik: string
  kelamin: string
  umur: string
  kelurahan: string
  rw: string
  rt: string
  rs: string
  tanggalRawat: string
  tanggalSelesai: string
  kondisi: string
  trombosit: string
  gejala: string
  wa: string
}

function formatSheetDate(value: string): string {
  const raw = value.trim()
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

function parseDbdRows(rows: string[][]): DbdReport[] {
  const reports: DbdReport[] = []
  for (const row of rows.slice(1)) {
    const tanggal = (row[3] ?? '').trim()
    const nama = (row[5] ?? '').trim()
    if (!tanggal || !nama) continue
    const date = new Date(tanggal)
    const dateMs = Number.isNaN(date.getTime()) ? 0 : new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
    reports.push({
      dateMs,
      tanggalSakit: formatSheetDate(tanggal),
      nama,
      nik: (row[4] ?? '').trim(),
      kelamin: (row[6] ?? '').trim(),
      umur: (row[7] ?? '').trim(),
      kelurahan: (row[12] ?? '').trim().toUpperCase(),
      rw: (row[13] ?? '').trim(),
      rt: (row[14] ?? '').trim(),
      rs: (row[21] ?? '').trim(),
      tanggalRawat: formatSheetDate(row[20] ?? ''),
      tanggalSelesai: formatSheetDate(row[22] ?? ''),
      kondisi: (row[23] ?? '').trim(),
      trombosit: (row[24] ?? '').trim(),
      gejala: (row[25] ?? '').trim(),
      wa: (row[29] ?? '').trim(),
    })
  }
  return reports
}

function LaporanDbdPage({ profile }: { profile?: UserProfile | null }) {
  const [reports, setReports] = useState<DbdReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterKelurahan, setFilterKelurahan] = useState('')
  const [filterStart, setFilterStart] = useState(defaultFilterStart)
  const [filterEnd, setFilterEnd] = useState(defaultFilterEnd)
  const [searchQuery, setSearchQuery] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      // Mode demo: pakai data dummy lokal, tanpa fetch ke Google Sheet asli.
      if (isDemoSessionActive()) {
        setReports(parseDbdRows(parseCsv(DEMO_DBD_SHEET_CSV)))
      } else {
        const res = await fetch(DBD_SHEET_CSV_URL)
        if (!res.ok) throw new Error(`Google Sheet merespons HTTP ${res.status}`)
        const text = await res.text()
        setReports(parseDbdRows(parseCsv(text)))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data laporan.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const kelurahanOptions = [...new Set(reports.map((r) => r.kelurahan))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'id-ID'))

  const filtered = reports.filter((r) => {
    if (filterKelurahan && r.kelurahan !== filterKelurahan) return false
    if (!inDateRange(r.dateMs, dateRangeMs(filterStart, filterEnd))) return false
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      // Pola "RW 1" / "RT 2" → cocokkan angka persis (agar "RW 1" tidak ikut menarik RW 13/18).
      const rwRt = q.match(/^(rw|rt)\s*(\d+)$/)
      if (rwRt) {
        const wanted = Number.parseInt(rwRt[2], 10)
        const raw = rwRt[1] === 'rw' ? r.rw : r.rt
        const actual = raw.match(/\d+/) ? Number.parseInt(raw.match(/\d+/)![0], 10) : null
        if (actual === null || actual !== wanted) return false
      } else {
        const haystack = [r.tanggalSakit, r.nama, r.nik, r.kelamin, r.umur, r.kelurahan, `RW ${r.rw}`, `RT ${r.rt}`, r.rs, r.tanggalRawat, r.tanggalSelesai, r.kondisi, r.trombosit, r.gejala, r.wa]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
    }
    return true
  })

  const totalKasus = filtered.length
  const totalSembuh = filtered.filter((r) => r.kondisi.toLowerCase().includes('sembuh')).length
  const totalMeninggal = filtered.filter((r) => r.kondisi.toLowerCase().includes('meninggal')).length
  const cfr = totalKasus > 0 ? (totalMeninggal / totalKasus) * 100 : 0

  function exportExcel() {
    if (filtered.length === 0) {
      window.alert('Tidak ada data laporan untuk diexport.')
      return
    }
    const header = ['Tanggal Mulai Sakit', 'Nama Pasien', 'NIK', 'Jenis Kelamin', 'Umur', 'Kelurahan', 'RW', 'RT', 'Dirawat Di', 'Mulai Dirawat', 'Selesai Dirawat', 'Kondisi Pulang', 'Trombosit Terendah', 'Gejala', 'No WhatsApp']
    const rows = filtered.map((r) => [r.tanggalSakit, r.nama, r.nik, r.kelamin, r.umur, r.kelurahan, r.rw, r.rt, r.rs, r.tanggalRawat, r.tanggalSelesai, r.kondisi, r.trombosit, r.gejala, r.wa])
    const today = new Date().toISOString().slice(0, 10)
    exportToExcel({ fileName: `laporan_dbd_${today}.xlsx`, sheetName: 'Laporan DBD', header, rows })
  }

  return (
    <section className="module-page">
      <header className="module-header">
        <div>
          <h2>Laporan DBD</h2>
          <p>Rekap laporan kasus DBD warga, terintegrasi dari Google Sheet.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {profile?.role === 'super_admin' && (
            <a
              className="secondary"
              href="https://docs.google.com/spreadsheets/d/1r3f7iJhjFaXHR3079dPg_xRPdBetzsskf09yfmDVZrs"
              onClick={(event) => { if (notifyGoogleDemoOnly('sheet')) event.preventDefault() }}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: 'none' }}
            >Buka Google Sheet</a>
          )}
          <a
            className="primary"
            href="https://docs.google.com/forms/d/e/1FAIpQLSfX4jfr19Nw8GNm0VJteEDtde1lJmm-NOxb4OVdPlhhdrI9Uw/viewform"
            onClick={(event) => { if (notifyGoogleDemoOnly('form')) event.preventDefault() }}
            target="_blank"
            rel="noreferrer"
            style={{ textDecoration: 'none' }}
          >Input Laporan DBD</a>
          <button className="secondary" onClick={() => void load()} type="button">Muat Ulang</button>
        </div>
      </header>

      {error && <div className="form-error" style={{ marginBottom: '16px' }}>{error}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <span className="stat-icon teal">🦟</span>
          <div>
            <p>Total Kasus</p>
            <strong>{loading ? '…' : totalKasus}</strong>
            <small>Kasus DBD dilaporkan</small>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon green">❤</span>
          <div>
            <p>Sembuh</p>
            <strong>{loading ? '…' : totalSembuh}</strong>
            <small>Kondisi pulang sembuh</small>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon coral">✝</span>
          <div>
            <p>Meninggal</p>
            <strong>{loading ? '…' : totalMeninggal}</strong>
            <small>Kondisi pulang meninggal</small>
          </div>
        </article>
        <article className="stat-card">
          <span className="stat-icon gold">%</span>
          <div>
            <p>CFR</p>
            <strong>{loading ? '…' : `${cfr.toFixed(1)}%`}</strong>
            <small>Meninggal / total kasus</small>
          </div>
        </article>
      </div>

      <div className="form-section" style={{ padding: '16px', marginBottom: '20px' }}>
        <div className="filter-grid cols-4" style={{ gap: '16px', margin: 0 }}>
          <label>Filter Kelurahan
            <select value={filterKelurahan} onChange={(e) => setFilterKelurahan(e.target.value)}>
              <option value="">Semua Kelurahan</option>
              {kelurahanOptions.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
          <label>Tanggal Mulai Sakit (dari)
            <input type="date" value={filterStart} onChange={(e) => setFilterStart(e.target.value)} />
          </label>
          <label>Tanggal Mulai Sakit (sampai)
            <input type="date" value={filterEnd} onChange={(e) => setFilterEnd(e.target.value)} min={filterStart || undefined} />
          </label>
          <label>Pencarian
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Cari semua kolom (nama, NIK, kelurahan, RW, RT, RS, gejala, ...)" />
          </label>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap' }}>
          <button className="secondary" onClick={() => { setFilterKelurahan(''); setFilterStart(defaultFilterStart()); setFilterEnd(defaultFilterEnd()); setSearchQuery('') }} type="button">Reset Filter</button>
          <span style={{ color: 'var(--muted)', fontSize: '13px' }}>Menampilkan {filtered.length} dari {reports.length} laporan · Periode {filterStart || '-'} s/d {filterEnd || '-'}</span>
        </div>
      </div>

      {loading ? <div className="empty-state"><span>🦟</span><h2>Memuat data laporan…</h2></div> : filtered.length === 0 ? <div className="empty-state"><span>🦟</span><h2>Tidak ada data laporan</h2><p>Ubah filter atau muat ulang data dari Google Sheet.</p></div> : (
        <div className="data-table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '50px' }}>No</th>
                <th>Mulai Sakit</th>
                <th>Nama Pasien</th>
                <th>L/P</th>
                <th>Umur</th>
                <th>Kelurahan</th>
                <th>RW</th>
                <th>RT</th>
                <th>Dirawat Di</th>
                <th>Mulai Dirawat</th>
                <th>Selesai Dirawat</th>
                <th>Kondisi Pulang</th>
                <th>Trombosit Terendah</th>
                <th>Gejala</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r, index) => (
                <tr key={`${r.nik}-${r.nama}-${index}`}>
                  <td style={{ textAlign: 'center', fontWeight: '600' }}>{index + 1}</td>
                  <td>{r.tanggalSakit}</td>
                  <td><strong>{r.nama}</strong></td>
                  <td style={{ textAlign: 'center' }}>{r.kelamin}</td>
                  <td>{r.umur}</td>
                  <td>{r.kelurahan}</td>
                  <td style={{ textAlign: 'center' }}>{r.rw || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{r.rt || '-'}</td>
                  <td>{r.rs}</td>
                  <td>{r.tanggalRawat || '-'}</td>
                  <td>{r.tanggalSelesai || '-'}</td>
                  <td>{r.kondisi || '-'}</td>
                  <td style={{ textAlign: 'center' }}>{r.trombosit || '-'}</td>
                  <td>{r.gejala || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && filtered.length > 0 && (
        <div className="form-actions" style={{ marginTop: '16px' }}>
          <button className="primary" onClick={exportExcel} type="button">Export Excel</button>
        </div>
      )}
    </section>
  )
}

export default App
