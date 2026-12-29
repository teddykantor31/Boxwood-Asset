// Unified Data Store: Supabase Cloud Mode + Local Demo Mode
import { getSupabaseConfig } from './config.js';

const LOCAL_DB_KEY = 'blc_asset_local_db_v1';

const DEFAULT_CATEGORIES = [
  { id: 'cat-1', name: 'IT & Computers', code: 'IT', default_useful_life_years: 4, description: 'Laptops, Chromebooks, desktops, tablets' },
  { id: 'cat-2', name: 'Classroom AV', code: 'AV', default_useful_life_years: 5, description: 'Smartboards, projectors, audio systems' },
  { id: 'cat-3', name: 'Lab & STEM Equipment', code: 'STEM', default_useful_life_years: 7, description: 'Microscopes, robotics kits, 3D printers' },
  { id: 'cat-4', name: 'Furniture & Fixtures', code: 'FURN', default_useful_life_years: 10, description: 'Desks, chairs, whiteboards, cabinets' },
  { id: 'cat-5', name: 'Library & Media', code: 'LIB', default_useful_life_years: 5, description: 'E-readers, media carts, cameras' },
  { id: 'cat-6', name: 'Facilities & Safety', code: 'FAC', default_useful_life_years: 8, description: 'HVAC, AEDs, security & maintenance tools' },
];

const DEFAULT_LOCATIONS = [
  { id: 'loc-1', name: 'Main Campus - Room 101', building: 'Main Building', room: '101', notes: 'Elementary Classroom' },
  { id: 'loc-2', name: 'Main Campus - Room 204', building: 'Main Building', room: '204', notes: 'Science Lab' },
  { id: 'loc-3', name: 'STEM Innovation Lab', building: 'Annex Building', room: '105', notes: 'Robotics & 3D Printing' },
  { id: 'loc-4', name: 'Media Center & Library', building: 'Main Building', room: '110', notes: 'Chromebook & Tablet Carts' },
  { id: 'loc-5', name: 'Admin & Front Office', building: 'Main Building', room: '100', notes: 'Administrative Workstations' },
  { id: 'loc-6', name: 'IT Storage Vault', building: 'Main Building', room: 'B12', notes: 'Spare Hardware & Staging' },
];

const DEFAULT_DEPARTMENTS = [
  { id: 'dep-1', name: 'Instruction', head_name: 'Academic Dean' },
  { id: 'dep-2', name: 'STEM & Science', head_name: 'STEM Coordinator' },
  { id: 'dep-3', name: 'Information Technology', head_name: 'IT Director' },
  { id: 'dep-4', name: 'Administration', head_name: 'Center Director' },
  { id: 'dep-5', name: 'Facilities', head_name: 'Operations Manager' },
];

function createSeedLocalDb() {
  const today = new Date();
  const iso = (daysOffset) => {
    const d = new Date(today.getTime() + daysOffset * 86400000);
    return d.toISOString().slice(0, 10);
  };

  return {
    categories: structuredClone(DEFAULT_CATEGORIES),
    locations: structuredClone(DEFAULT_LOCATIONS),
    departments: structuredClone(DEFAULT_DEPARTMENTS),
    profiles: [
      { id: 'usr-1', email: 'director@boxwoodlearning.org', full_name: 'Elena Vance', role: 'admin', department: 'Administration', is_active: true, created_at: iso(-180) },
      { id: 'usr-2', email: 'it.lead@boxwoodlearning.org', full_name: 'Marcus Chen', role: 'staff', department: 'Information Technology', is_active: true, created_at: iso(-150) },
      { id: 'usr-3', email: 'stem@boxwoodlearning.org', full_name: 'Priya Patel', role: 'staff', department: 'STEM & Science', is_active: true, created_at: iso(-120) },
      { id: 'usr-4', email: 'teacher@boxwoodlearning.org', full_name: 'Jordan Brooks', role: 'staff', department: 'Instruction', is_active: true, created_at: iso(-90) },
    ],
    assets: [
      {
        id: 'ast-1', asset_tag: 'BLC-0001', name: 'Dell Latitude 5440 Teacher Laptop',
        category: 'IT & Computers', location: 'Main Campus - Room 101', department: 'Instruction',
        brand: 'Dell', model: 'Latitude 5440', serial_number: 'DL5440-9821A',
        status: 'checked_out', assigned_to: 'Ms. Clara Jenkins', checkout_date: iso(-25), due_date: iso(65),
        purchase_date: iso(-420), purchase_cost: 1249.00, salvage_value: 150.00, useful_life_years: 4,
        depreciation_method: 'straight_line', warranty_expiry: iso(310), vendor: 'CDW-G Education',
        notes: 'Includes USB-C docking station and protective sleeve.', created_at: iso(-420)
      },
      {
        id: 'ast-2', asset_tag: 'BLC-0002', name: 'Promethean ActivPanel 75" Smartboard',
        category: 'Classroom AV', location: 'Main Campus - Room 101', department: 'Instruction',
        brand: 'Promethean', model: 'ActivPanel 9', serial_number: 'PRM-759022',
        status: 'available', assigned_to: '', checkout_date: null, due_date: null,
        purchase_date: iso(-610), purchase_cost: 3890.00, salvage_value: 300.00, useful_life_years: 5,
        depreciation_method: 'straight_line', warranty_expiry: iso(42), vendor: 'Troxell Communications',
        notes: 'Mounted on east wall; firmware v4.2.', created_at: iso(-610)
      },
      {
        id: 'ast-3', asset_tag: 'BLC-0003', name: 'Prusa MK4 3D Printer',
        category: 'Lab & STEM Equipment', location: 'STEM Innovation Lab', department: 'STEM & Science',
        brand: 'Prusa Research', model: 'Original Prusa MK4', serial_number: 'PRU-MK4-1108',
        status: 'maintenance', assigned_to: '', checkout_date: null, due_date: null,
        purchase_date: iso(-300), purchase_cost: 1099.00, salvage_value: 100.00, useful_life_years: 7,
        depreciation_method: 'declining_balance', warranty_expiry: iso(65), vendor: 'Printed Solid',
        notes: 'Nozzle & thermistor calibration scheduled.', created_at: iso(-300)
      },
      {
        id: 'ast-4', asset_tag: 'BLC-0004', name: 'AmScope Trinocular Compound Microscope',
        category: 'Lab & STEM Equipment', location: 'Main Campus - Room 204', department: 'STEM & Science',
        brand: 'AmScope', model: 'T490B-DK', serial_number: 'AMS-490-4412',
        status: 'available', assigned_to: '', checkout_date: null, due_date: null,
        purchase_date: iso(-800), purchase_cost: 645.00, salvage_value: 75.00, useful_life_years: 7,
        depreciation_method: 'straight_line', warranty_expiry: iso(-45), vendor: 'Carolina Biological',
        notes: 'Optics cleaned quarterly.', created_at: iso(-800)
      },
      {
        id: 'ast-5', asset_tag: 'BLC-0005', name: 'Lenovo Chromebook 300e Cart (30-Unit)',
        category: 'IT & Computers', location: 'Media Center & Library', department: 'Information Technology',
        brand: 'Lenovo', model: '300e Gen 4 + Bretford Cart', serial_number: 'LNV-CART-05',
        status: 'checked_out', assigned_to: 'Grade 6 Social Studies', checkout_date: iso(-10), due_date: iso(-2),
        purchase_date: iso(-220), purchase_cost: 8950.00, salvage_value: 900.00, useful_life_years: 4,
        depreciation_method: 'straight_line', warranty_expiry: iso(510), vendor: 'CDW-G Education',
        notes: '30 Chromebooks tagged BLC-0005-01..30 inside cart.', created_at: iso(-220)
      },
      {
        id: 'ast-6', asset_tag: 'BLC-0006', name: 'Epson PowerLite L530U Laser Projector',
        category: 'Classroom AV', location: 'Main Campus - Room 204', department: 'Instruction',
        brand: 'Epson', model: 'PowerLite L530U', serial_number: 'EPS-530U-771',
        status: 'available', assigned_to: '', checkout_date: null, due_date: null,
        purchase_date: iso(-500), purchase_cost: 2150.00, salvage_value: 200.00, useful_life_years: 5,
        depreciation_method: 'straight_line', warranty_expiry: iso(25), vendor: 'B&H Education',
        notes: 'Ceiling mount; 1,420 lamp/laser hours logged.', created_at: iso(-500)
      },
      {
        id: 'ast-7', asset_tag: 'BLC-0007', name: 'ZOLL AED Plus Defibrillator',
        category: 'Facilities & Safety', location: 'Admin & Front Office', department: 'Facilities',
        brand: 'ZOLL', model: 'AED Plus', serial_number: 'ZOL-AED-3091',
        status: 'available', assigned_to: '', checkout_date: null, due_date: null,
        purchase_date: iso(-720), purchase_cost: 1795.00, salvage_value: 0.00, useful_life_years: 8,
        depreciation_method: 'straight_line', warranty_expiry: iso(740), vendor: 'School Health Corp',
        notes: 'Pads & battery inspected monthly.', created_at: iso(-720)
      },
      {
        id: 'ast-8', asset_tag: 'BLC-0008', name: 'Apple iPad Air 5th Gen (Media Kit)',
        category: 'Library & Media', location: 'Media Center & Library', department: 'Instruction',
        brand: 'Apple', model: 'iPad Air M1', serial_number: 'APL-IPAD-8831',
        status: 'checked_out', assigned_to: 'Mr. David Morales', checkout_date: iso(-5), due_date: iso(14),
        purchase_date: iso(-365), purchase_cost: 749.00, salvage_value: 120.00, useful_life_years: 4,
        depreciation_method: 'declining_balance', warranty_expiry: iso(18), vendor: 'Apple Education',
        notes: 'Managed via Apple School Manager MDM.', created_at: iso(-365)
      },
      {
        id: 'ast-9', asset_tag: 'BLC-0009', name: 'Steelcase Ergonomic Teacher Desk',
        category: 'Furniture & Fixtures', location: 'Admin & Front Office', department: 'Administration',
        brand: 'Steelcase', model: 'Series 5 Sit-Stand', serial_number: 'STC-DESK-214',
        status: 'available', assigned_to: '', checkout_date: null, due_date: null,
        purchase_date: iso(-910), purchase_cost: 1120.00, salvage_value: 150.00, useful_life_years: 10,
        depreciation_method: 'straight_line', warranty_expiry: iso(900), vendor: 'School Outfitters',
        notes: 'Maple finish with cable tray.', created_at: iso(-910)
      },
      {
        id: 'ast-10', asset_tag: 'BLC-0010', name: 'SPIKE Prime LEGO Robotics Class Set',
        category: 'Lab & STEM Equipment', location: 'STEM Innovation Lab', department: 'STEM & Science',
        brand: 'LEGO Education', model: 'SPIKE Prime 45678', serial_number: 'LGO-SPK-9910',
        status: 'available', assigned_to: '', checkout_date: null, due_date: null,
        purchase_date: iso(-180), purchase_cost: 1590.00, salvage_value: 200.00, useful_life_years: 5,
        depreciation_method: 'straight_line', warranty_expiry: iso(185), vendor: 'LEGO Education',
        notes: '4 complete kits in labeled bins.', created_at: iso(-180)
      },
    ],
    maintenance_logs: [
      {
        id: 'mnt-1', asset_id: 'ast-3', asset_tag: 'BLC-0003', asset_name: 'Prusa MK4 3D Printer',
        title: 'Hotend nozzle replacement & belt tensioning', maintenance_type: 'repair',
        priority: 'high', status: 'in_progress', scheduled_date: iso(0), completed_date: null,
        cost: 85.00, vendor: 'Printed Solid', performed_by: 'Marcus Chen',
        notes: 'Replaced 0.4mm brass nozzle; testing first-layer calibration.', created_at: iso(-2)
      },
      {
        id: 'mnt-2', asset_id: 'ast-7', asset_tag: 'BLC-0007', asset_name: 'ZOLL AED Plus Defibrillator',
        title: 'Quarterly AED battery & pad readiness inspection', maintenance_type: 'inspection',
        priority: 'critical', status: 'scheduled', scheduled_date: iso(7), completed_date: null,
        cost: 0.00, vendor: 'Internal Safety Team', performed_by: 'Operations Manager',
        notes: 'Verify green status indicator and pad expiration dates.', created_at: iso(-10)
      },
      {
        id: 'mnt-3', asset_id: 'ast-6', asset_tag: 'BLC-0006', asset_name: 'Epson PowerLite L530U Laser Projector',
        title: 'Air filter cleaning & keystone alignment', maintenance_type: 'preventive',
        priority: 'low', status: 'completed', scheduled_date: iso(-18), completed_date: iso(-17),
        cost: 0.00, vendor: 'Internal IT', performed_by: 'Marcus Chen',
        notes: 'Filter vacuumed; brightness nominal.', created_at: iso(-20)
      },
    ],
    asset_transactions: [
      { id: 'tx-1', asset_id: 'ast-5', asset_tag: 'BLC-0005', asset_name: 'Lenovo Chromebook 300e Cart (30-Unit)', action: 'check_out', actor_name: 'Marcus Chen', target_person: 'Grade 6 Social Studies', due_date: iso(-2), notes: 'Checked out for state history project.', created_at: new Date(today.getTime() - 10 * 86400000).toISOString() },
      { id: 'tx-2', asset_id: 'ast-8', asset_tag: 'BLC-0008', asset_name: 'Apple iPad Air 5th Gen (Media Kit)', action: 'check_out', actor_name: 'Elena Vance', target_person: 'Mr. David Morales', due_date: iso(14), notes: 'Audio recording workshop.', created_at: new Date(today.getTime() - 5 * 86400000).toISOString() },
      { id: 'tx-3', asset_id: 'ast-3', asset_tag: 'BLC-0003', asset_name: 'Prusa MK4 3D Printer', action: 'maintenance', actor_name: 'Marcus Chen', target_person: '', due_date: null, notes: 'Moved to maintenance for nozzle replacement.', created_at: new Date(today.getTime() - 2 * 86400000).toISOString() },
    ],
  };
}

class DataStore {
  constructor() {
    this.mode = 'local'; // 'local' | 'supabase'
    this.supabase = null;
    this.session = null;
    this.currentUser = null;
    this.state = {
      assets: [],
      maintenance_logs: [],
      asset_transactions: [],
      profiles: [],
      categories: [],
      locations: [],
      departments: [],
    };
  }

  async init() {
    const cfg = getSupabaseConfig();
    if (cfg.supabaseUrl && cfg.supabaseKey) {
      try {
        const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
        this.supabase = createClient(cfg.supabaseUrl, cfg.supabaseKey);
        this.mode = 'supabase';
        const { data: { session } } = await this.supabase.auth.getSession();
        this.session = session;
        if (session) {
          const res = await this.loadCloudData();
          return {
            mode: 'supabase',
            authenticated: true,
            pendingApproval: Boolean(res?.pendingApproval),
          };
        }
        return { mode: 'supabase', authenticated: false, pendingApproval: false };
      } catch (err) {
        console.error('Supabase init failed, falling back to local mode:', err);
        this.mode = 'local';
        this.supabase = null;
      }
    }

    this.mode = 'local';
    this.loadLocalDb();
    return { mode: 'local', authenticated: true };
  }

  loadLocalDb() {
    let raw = localStorage.getItem(LOCAL_DB_KEY);
    if (!raw) {
      const seed = createSeedLocalDb();
      localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(seed));
      raw = JSON.stringify(seed);
    }
    const parsed = JSON.parse(raw);
    this.state = {
      assets: parsed.assets || [],
      maintenance_logs: parsed.maintenance_logs || [],
      asset_transactions: parsed.asset_transactions || [],
      profiles: parsed.profiles || [],
      categories: parsed.categories || structuredClone(DEFAULT_CATEGORIES),
      locations: parsed.locations || structuredClone(DEFAULT_LOCATIONS),
      departments: parsed.departments || structuredClone(DEFAULT_DEPARTMENTS),
    };
    this.currentUser = this.state.profiles[0] || {
      id: 'usr-1',
      email: 'director@boxwoodlearning.org',
      full_name: 'Elena Vance',
      role: 'admin',
      department: 'Administration',
      is_active: true,
    };
  }

  saveLocalDb() {
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(this.state));
  }

  resetDemoData() {
    const seed = createSeedLocalDb();
    localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(seed));
    this.loadLocalDb();
  }

  async loadCloudData() {
    if (!this.supabase || !this.session) return { pendingApproval: false };
    const userId = this.session.user.id;

    // Check user's profile & admin approval status first
    const { data: ownProfile, error: profErr } = await this.supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (profErr) throw profErr;

    if (!ownProfile || !ownProfile.is_active) {
      this.currentUser = ownProfile || {
        id: userId,
        email: this.session.user.email,
        full_name: this.session.user.user_metadata?.full_name || this.session.user.email,
        role: 'staff',
        is_active: false,
      };
      this.state = {
        assets: [],
        maintenance_logs: [],
        asset_transactions: [],
        profiles: [],
        categories: [],
        locations: [],
        departments: [],
      };
      return { pendingApproval: true };
    }

    const [assetsRes, maintRes, txRes, profRes, catRes, locRes, depRes] = await Promise.all([
      this.supabase.from('assets').select('*').order('created_at', { ascending: false }),
      this.supabase.from('maintenance_logs').select('*').order('created_at', { ascending: false }),
      this.supabase.from('asset_transactions').select('*').order('created_at', { ascending: false }).limit(250),
      this.supabase.from('profiles').select('*').order('created_at', { ascending: true }),
      this.supabase.from('categories').select('*').order('name', { ascending: true }),
      this.supabase.from('locations').select('*').order('name', { ascending: true }),
      this.supabase.from('departments').select('*').order('name', { ascending: true }),
    ]);

    if (assetsRes.error) throw assetsRes.error;

    this.state.assets = assetsRes.data || [];
    this.state.maintenance_logs = maintRes.data || [];
    this.state.asset_transactions = txRes.data || [];
    this.state.profiles = profRes.data || [];
    this.state.categories = catRes.data?.length ? catRes.data : structuredClone(DEFAULT_CATEGORIES);
    this.state.locations = locRes.data?.length ? locRes.data : structuredClone(DEFAULT_LOCATIONS);
    this.state.departments = depRes.data?.length ? depRes.data : structuredClone(DEFAULT_DEPARTMENTS);

    this.currentUser = ownProfile;
    return { pendingApproval: false };
  }

  async signIn(email, password) {
    if (!this.supabase) throw new Error('Supabase not configured');
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    this.session = data.session;
    await this.loadCloudData();
    return data;
  }

  async signUp(email, password, fullName) {
    if (!this.supabase) throw new Error('Supabase not configured');
    const { data, error } = await this.supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) throw error;
    if (data.session) {
      this.session = data.session;
      await this.loadCloudData();
    }
    return data;
  }

  async signInWithGoogle() {
    if (!this.supabase) throw new Error('Supabase not configured');
    const redirectTo = window.location.origin + window.location.pathname;
    const { data, error } = await this.supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) throw error;
    return data;
  }

  async signOut() {
    if (this.supabase) {
      await this.supabase.auth.signOut();
    }
    this.session = null;
    this.currentUser = null;
  }

  generateNextAssetTag() {
    let maxNum = 0;
    for (const a of this.state.assets) {
      const m = String(a.asset_tag || '').match(/BLC-(\d+)/i);
      if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    }
    return `BLC-${String(maxNum + 1).padStart(4, '0')}`;
  }

  async saveAsset(assetPayload, existingId = null) {
    const actor = this.currentUser?.full_name || 'System';
    if (this.mode === 'supabase') {
      if (existingId) {
        const { data, error } = await this.supabase
          .from('assets')
          .update({ ...assetPayload, updated_at: new Date().toISOString() })
          .eq('id', existingId)
          .select()
          .single();
        if (error) throw error;
        await this.recordTransaction({
          asset_id: data.id,
          asset_tag: data.asset_tag,
          asset_name: data.name,
          action: 'updated',
          actor_name: actor,
          notes: 'Asset record updated.',
        });
        await this.loadCloudData();
        return data;
      } else {
        const { data, error } = await this.supabase
          .from('assets')
          .insert([{ ...assetPayload, created_by: this.currentUser?.id || null }])
          .select()
          .single();
        if (error) throw error;
        await this.recordTransaction({
          asset_id: data.id,
          asset_tag: data.asset_tag,
          asset_name: data.name,
          action: 'created',
          actor_name: actor,
          notes: 'Asset registered in Boxwood Learning Center.',
        });
        await this.loadCloudData();
        return data;
      }
    }

    // Local mode
    if (existingId) {
      const idx = this.state.assets.findIndex((a) => a.id === existingId);
      if (idx === -1) throw new Error('Asset not found');
      this.state.assets[idx] = { ...this.state.assets[idx], ...assetPayload, updated_at: new Date().toISOString() };
      await this.recordTransaction({
        asset_id: existingId,
        asset_tag: this.state.assets[idx].asset_tag,
        asset_name: this.state.assets[idx].name,
        action: 'updated',
        actor_name: actor,
        notes: 'Asset record updated.',
      });
      this.saveLocalDb();
      return this.state.assets[idx];
    } else {
      const item = {
        ...assetPayload,
        id: 'ast-' + crypto.randomUUID().slice(0, 8),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      this.state.assets.unshift(item);
      await this.recordTransaction({
        asset_id: item.id,
        asset_tag: item.asset_tag,
        asset_name: item.name,
        action: 'created',
        actor_name: actor,
        notes: 'Asset registered in Boxwood Learning Center.',
      });
      this.saveLocalDb();
      return item;
    }
  }

  async deleteAsset(assetId) {
    const target = this.state.assets.find((a) => a.id === assetId);
    if (this.mode === 'supabase') {
      const { error } = await this.supabase.from('assets').delete().eq('id', assetId);
      if (error) throw error;
      await this.loadCloudData();
      return;
    }
    this.state.assets = this.state.assets.filter((a) => a.id !== assetId);
    this.state.maintenance_logs = this.state.maintenance_logs.filter((m) => m.asset_id !== assetId);
    if (target) {
      await this.recordTransaction({
        asset_id: null,
        asset_tag: target.asset_tag,
        asset_name: target.name,
        action: 'deleted',
        actor_name: this.currentUser?.full_name || 'System',
        notes: 'Asset deleted from register.',
      });
    }
    this.saveLocalDb();
  }

  async checkOutAsset(assetId, { assigned_to, due_date, notes }) {
    const asset = this.state.assets.find((a) => a.id === assetId);
    if (!asset) throw new Error('Asset not found');
    const today = new Date().toISOString().slice(0, 10);
    const patch = {
      status: 'checked_out',
      assigned_to,
      checkout_date: today,
      due_date: due_date || null,
    };

    if (this.mode === 'supabase') {
      const { error } = await this.supabase.from('assets').update(patch).eq('id', assetId);
      if (error) throw error;
      await this.recordTransaction({
        asset_id: assetId,
        asset_tag: asset.asset_tag,
        asset_name: asset.name,
        action: 'check_out',
        actor_name: this.currentUser?.full_name || 'System',
        target_person: assigned_to,
        due_date: due_date || null,
        notes: notes || `Checked out to ${assigned_to}`,
      });
      await this.loadCloudData();
      return;
    }

    Object.assign(asset, patch, { updated_at: new Date().toISOString() });
    await this.recordTransaction({
      asset_id: assetId,
      asset_tag: asset.asset_tag,
      asset_name: asset.name,
      action: 'check_out',
      actor_name: this.currentUser?.full_name || 'System',
      target_person: assigned_to,
      due_date: due_date || null,
      notes: notes || `Checked out to ${assigned_to}`,
    });
    this.saveLocalDb();
  }

  async checkInAsset(assetId, { conditionNotes, newLocation }) {
    const asset = this.state.assets.find((a) => a.id === assetId);
    if (!asset) throw new Error('Asset not found');
    const prevAssignee = asset.assigned_to || '';
    const patch = {
      status: 'available',
      assigned_to: '',
      checkout_date: null,
      due_date: null,
      ...(newLocation ? { location: newLocation } : {}),
    };

    if (this.mode === 'supabase') {
      const { error } = await this.supabase.from('assets').update(patch).eq('id', assetId);
      if (error) throw error;
      await this.recordTransaction({
        asset_id: assetId,
        asset_tag: asset.asset_tag,
        asset_name: asset.name,
        action: 'check_in',
        actor_name: this.currentUser?.full_name || 'System',
        target_person: prevAssignee,
        notes: conditionNotes || `Returned from ${prevAssignee || 'custody'}.`,
      });
      await this.loadCloudData();
      return;
    }

    Object.assign(asset, patch, { updated_at: new Date().toISOString() });
    await this.recordTransaction({
      asset_id: assetId,
      asset_tag: asset.asset_tag,
      asset_name: asset.name,
      action: 'check_in',
      actor_name: this.currentUser?.full_name || 'System',
      target_person: prevAssignee,
      notes: conditionNotes || `Returned from ${prevAssignee || 'custody'}.`,
    });
    this.saveLocalDb();
  }

  async saveMaintenance(payload, existingId = null) {
    const asset = this.state.assets.find((a) => a.id === payload.asset_id);
    const fullPayload = {
      ...payload,
      asset_tag: asset?.asset_tag || payload.asset_tag || '',
      asset_name: asset?.name || payload.asset_name || '',
    };

    const isOpenTicket = fullPayload.status === 'scheduled' || fullPayload.status === 'in_progress';
    const isClosedTicket = fullPayload.status === 'completed' || fullPayload.status === 'cancelled';

    if (this.mode === 'supabase') {
      if (existingId) {
        const { error } = await this.supabase.from('maintenance_logs').update(fullPayload).eq('id', existingId);
        if (error) throw error;
      } else {
        const { error } = await this.supabase.from('maintenance_logs').insert([{ ...fullPayload, created_by: this.currentUser?.id || null }]);
        if (error) throw error;
      }
      if (isOpenTicket && asset && asset.status !== 'maintenance') {
        await this.supabase.from('assets').update({ status: 'maintenance' }).eq('id', asset.id);
      } else if (isClosedTicket && asset && asset.status === 'maintenance') {
        await this.supabase.from('assets').update({ status: 'available' }).eq('id', asset.id);
      }
      await this.recordTransaction({
        asset_id: asset?.id || null,
        asset_tag: fullPayload.asset_tag,
        asset_name: fullPayload.asset_name,
        action: 'maintenance',
        actor_name: this.currentUser?.full_name || 'System',
        notes: `Tech Ticket: ${fullPayload.title} (${fullPayload.status})`,
      });
      await this.loadCloudData();
      return;
    }

    if (existingId) {
      const idx = this.state.maintenance_logs.findIndex((m) => m.id === existingId);
      if (idx !== -1) this.state.maintenance_logs[idx] = { ...this.state.maintenance_logs[idx], ...fullPayload };
    } else {
      this.state.maintenance_logs.unshift({
        ...fullPayload,
        id: 'mnt-' + crypto.randomUUID().slice(0, 8),
        created_at: new Date().toISOString(),
      });
    }
    if (isOpenTicket && asset) {
      asset.status = 'maintenance';
    } else if (isClosedTicket && asset && asset.status === 'maintenance') {
      asset.status = 'available';
    }
    await this.recordTransaction({
      asset_id: asset?.id || null,
      asset_tag: fullPayload.asset_tag,
      asset_name: fullPayload.asset_name,
      action: 'maintenance',
      actor_name: this.currentUser?.full_name || 'System',
      notes: `Tech Ticket: ${fullPayload.title} (${fullPayload.status})`,
    });
    this.saveLocalDb();
  }

  async saveLookup(table, item) {
    if (this.mode === 'supabase') {
      const { error } = await this.supabase.from(table).insert([item]);
      if (error) throw error;
      await this.loadCloudData();
      return;
    }
    this.state[table].push({ ...item, id: table.slice(0, 3) + '-' + crypto.randomUUID().slice(0, 6) });
    this.saveLocalDb();
  }

  async deleteLookup(table, id) {
    if (this.mode === 'supabase') {
      const { error } = await this.supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      await this.loadCloudData();
      return;
    }
    this.state[table] = this.state[table].filter((x) => x.id !== id);
    this.saveLocalDb();
  }

  async updateUserProfile(profileId, patch) {
    if (this.mode === 'supabase') {
      const { error } = await this.supabase.from('profiles').update(patch).eq('id', profileId);
      if (error) throw error;
      await this.loadCloudData();
      return;
    }
    const idx = this.state.profiles.findIndex((p) => p.id === profileId);
    if (idx !== -1) {
      this.state.profiles[idx] = { ...this.state.profiles[idx], ...patch };
      this.saveLocalDb();
    }
  }

  async addLocalUser(userObj) {
    if (this.mode === 'supabase') {
      throw new Error('In Cloud Mode, users sign up via the Login / Invite screen and appear automatically.');
    }
    this.state.profiles.push({
      ...userObj,
      id: 'usr-' + crypto.randomUUID().slice(0, 8),
      is_active: true,
      created_at: new Date().toISOString().slice(0, 10),
    });
    this.saveLocalDb();
  }

  async recordTransaction(tx) {
    if (this.mode === 'supabase') {
      await this.supabase.from('asset_transactions').insert([{ ...tx, actor_id: this.currentUser?.id || null }]);
      return;
    }
    this.state.asset_transactions.unshift({
      ...tx,
      id: 'tx-' + crypto.randomUUID().slice(0, 8),
      created_at: new Date().toISOString(),
    });
  }
}

export const store = new DataStore();
