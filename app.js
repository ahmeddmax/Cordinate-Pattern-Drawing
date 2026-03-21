const state = {
    spsPoints: [],      // Array of parsed SPS point objects
    vapsPoints: [],     // Array of parsed VAPS point objects / distinct points
    vapsRawPoints: [],  // Actual physical coordinates mapped
    rpsPoints: [],      // Receiver points
    cogPoints: [],      // COG records
    apsRecords: [],     // APS vibrator quality records
    obsRecords: [],     // OBS observer log records
    linesMap: new Map(),
    rpsLinesMap: new Map(),
    camera: {
        x: 0,
        y: 0,
        zoom: 1
    },
    bounds: {
        minX: Infinity, minY: Infinity,
        maxX: -Infinity, maxY: -Infinity
    },
    isDragging: false,
    dragStart: { x: 0, y: 0 },
    hoveredPoint: null,
    searchedPoint: null,
    currentTool: 'pan',
    measureStartWorld: null,
    measureCurrentWorld: null,
    zoomBoxStart: null,
    zoomBoxCurrent: null,
    tooltipEnabled: true,
    statusBarEnabled: false,
    masterMap: new Map(), // Unified relational map: key="LINE-POINT" -> MasterRecord
    vapsSelectedRows: new Set(),
    vapsLastSelectedIndex: -1,
    apsSelectedRows: new Set(),
    apsLastSelectedIndex: -1
};

// DOM Elements
const elements = {
    spsDropzone: document.getElementById('sps-dropzone'),
    spsInput: document.getElementById('sps-file-input'),
    spsFileName: document.getElementById('sps-file-name'),
    vapsDropzone: document.getElementById('vaps-dropzone'),
    vapsInput: document.getElementById('vaps-file-input'),
    vapsFileName: document.getElementById('vaps-file-name'),
    rpsDropzone: document.getElementById('rps-dropzone'),
    rpsInput: document.getElementById('rps-file-input'),
    rpsFileName: document.getElementById('rps-file-name'),
    cogDropzone: document.getElementById('cog-dropzone'),
    cogFileInput: document.getElementById('cog-file-input'),
    cogFileName: document.getElementById('cog-file-name'),
    apsDropzone: document.getElementById('aps-dropzone'),
    apsInput: document.getElementById('aps-file-input'),
    apsFileName: document.getElementById('aps-file-name'),
    spsCount: document.getElementById('sps-count'),
    vapsCount: document.getElementById('vaps-count'),
    rpsCount: document.getElementById('rps-count'),
    cogCount: document.getElementById('cog-count'),
    canvas: document.getElementById('map-canvas'),
    canvasWrapper: document.getElementById('canvas-wrapper'),
    appContainer: document.getElementById('app-container'),
    mapToggleBtn: document.getElementById('map-toggle-btn'),
    resizer: document.getElementById('resizer'),
    placeholder: document.getElementById('canvas-placeholder'),
    zoomInBtn: document.getElementById('zoom-in'),
    zoomOutBtn: document.getElementById('zoom-out'),
    resetViewBtn: document.getElementById('reset-view'),
    tooltip: document.getElementById('tooltip'),
    cogInput: document.getElementById('cog-diameter'),
    searchLine: document.getElementById('search-line'),
    searchPoint: document.getElementById('search-point'),
    searchBtn: document.getElementById('search-btn'),
    searchError: document.getElementById('search-error'),
    measureBtn: document.getElementById('measure-btn'),
    zoomBoxBtn: document.getElementById('zoom-box-btn'),
    toggleTooltipBtn: document.getElementById('toggle-tooltip'),
    toggleStatusbarBtn: document.getElementById('toggle-statusbar'),
    statusBar: document.getElementById('status-bar'),
    statusBarContent: document.getElementById('status-bar-content'),
    // QC Tab
    apsCountBadge: document.getElementById('aps-count-badge'),
    qcTableBody: document.getElementById('qc-table-body'),
    // OBS Tab
    obsCountBadge: document.getElementById('obs-count-badge'),
    obsTableBody: document.getElementById('obs-table-body'),
    obsTotal: document.getElementById('obs-total'),
    obsVoid: document.getElementById('obs-void'),
    obsRepeats: document.getElementById('obs-repeats'),
    // Batch Upload
    batchDropzone: document.getElementById('batch-dropzone'),
    batchInput: document.getElementById('batch-file-input'),
    batchLog: document.getElementById('batch-log'),
    // Analysis Tab
    // Analysis Dashboard Modal
    analysisCountBadge: document.getElementById('analysis-count-badge'),
    analysisModal: document.getElementById('analysis-modal-overlay'),
    openDashboardBtn: document.getElementById('open-dashboard-btn'),
    closeDashboardBtn: document.getElementById('close-dashboard-btn'),
    // QC Criteria (now in global modal)
    qcSettingsBtn: document.getElementById('qc-settings-btn'),
    settingsOverlay: document.getElementById('settings-overlay'),
    settingsCloseBtn: document.getElementById('settings-close-btn'),
    qcProjectName: document.getElementById('qc-project-name'),
    projectNameDisplay: document.getElementById('project-name-display'),
    qcPeakPhase: document.getElementById('qc-peak-phase'),
    qcPeakDist: document.getElementById('qc-peak-dist'),
    qcDriveMin: document.getElementById('qc-drive-min'),
    qcDriveMax: document.getElementById('qc-drive-max'),
    qcDistPct: document.getElementById('qc-dist-pct'),
    qcSweepsPerPoint: document.getElementById('qc-sweeps-per-point'),
    qcApplyBtn: document.getElementById('qc-apply-btn'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
};

const ctx = elements.canvas.getContext('2d', { alpha: false });

// Custom Marker
const vibratorImg = new Image();
let vibratorImgLoaded = false;
vibratorImg.onload = () => {
    vibratorImgLoaded = true;
    render();
};
vibratorImg.src = 'vibrator.png';

// Sidebar Tabs
document.querySelectorAll('.sidebar-tab').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.sidebar-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(btn.dataset.tab).classList.add('active');
    });
});

// Initialize Canvas Size
function resizeCanvas() {
    const rect = elements.canvasWrapper.getBoundingClientRect();
    elements.canvas.width = rect.width * window.devicePixelRatio;
    elements.canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    render();
}

// Sidebar Resizer
let isResizingSidebar = false;

elements.resizer.addEventListener('mousedown', (e) => {
    isResizingSidebar = true;
    elements.resizer.classList.add('resizing');
    document.body.style.cursor = 'col-resize';
    // Prevent text selection while dragging
    e.preventDefault();
});

// ============ MAP TOGGLE ============

elements.mapToggleBtn.addEventListener('click', () => {
    elements.appContainer.classList.toggle('map-hidden');
    const isVisible = !elements.appContainer.classList.contains('map-hidden');
    elements.mapToggleBtn.classList.toggle('active', isVisible);
    if (isVisible) {
        setTimeout(() => {
            resizeCanvas();
            render();
        }, 350);
    }
});

// ============ THEME TOGGLE ============

function initTheme() {
    const savedTheme = localStorage.getItem('cpd-theme');
    if (savedTheme === 'light') {
        document.body.classList.add('light-mode');
    }
}

elements.themeToggleBtn?.addEventListener('click', () => {
    document.body.classList.toggle('light-mode');
    const isLight = document.body.classList.contains('light-mode');
    localStorage.setItem('cpd-theme', isLight ? 'light' : 'dark');
    
    // Force a re-render to update map colors if they depend on theme
    render();
});

initTheme();

// ============ FILE TYPE DETECTION ============

function detectFileType(fileName, content) {
    const ext = fileName.split('.').pop().toLowerCase();

    // Extension-based detection
    if (['sps', 's01'].includes(ext)) return 'sps';
    if (['rps', 'r01'].includes(ext)) return 'rps';
    if (ext === 'vaps' || ext === 'v01') return 'vaps';
    if (ext === 'cog') return 'cog';
    if (ext === 'aps') return 'aps';
    if (ext === 'obs') return 'obs';

    // Content-based fallback
    const lines = content.split('\n');
    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        // OBS files start with metadata then "File #"
        if (trimmed.startsWith('File #') || trimmed.startsWith('Comments:') || trimmed.startsWith('Date format:')) return 'obs';

        // SPS: starts with S or R and has specific column layout
        if (trimmed.startsWith('S') && trimmed.length > 65) {
            const eastTest = parseFloat(trimmed.substring(46, 55));
            if (!isNaN(eastTest)) return 'sps';
        }
        if (trimmed.startsWith('R') && trimmed.length > 65) {
            const eastTest = parseFloat(trimmed.substring(46, 55));
            if (!isNaN(eastTest)) return 'rps';
        }

        // COG: starts with C
        if (trimmed.startsWith('C') && trimmed.length > 50) {
            const cogEast = parseFloat(trimmed.substring(29, 38));
            if (!isNaN(cogEast)) return 'cog';
        }

        // APS vs VAPS: both start with A but APS has drive/phase at cols 29-36
        if (trimmed.startsWith('A') && trimmed.length > 55) {
            // APS has numeric drive at 29-32, phase at 32-36
            const driveTest = parseInt(trimmed.substring(29, 32).trim());
            const phaseTest = parseInt(trimmed.substring(32, 36).trim());
            if (!isNaN(driveTest) && !isNaN(phaseTest) && driveTest >= 0 && driveTest <= 100) {
                return 'aps';
            }
            return 'vaps';
        }

        // Tab-delimited data is likely OBS
        if (trimmed.split('\t').length >= 10) return 'obs';
    }

    return 'unknown';
}

// ============ BATCH UPLOAD PROCESSING ============

function processBatchFiles(filesData) {
    // filesData = [{name, content, type}, ...]
    const parseOrder = ['sps', 'rps', 'vaps', 'cog', 'aps', 'obs'];
    const grouped = {};
    parseOrder.forEach(t => grouped[t] = []);
    const unknowns = [];

    filesData.forEach(f => {
        if (grouped[f.type]) {
            grouped[f.type].push(f);
        } else {
            unknowns.push(f);
        }
    });

    // Parse in dependency order
    const parserMap = {
        sps: parseSPSFile,
        rps: parseRPSFile,
        vaps: parseVAPSFile,
        cog: parseCOGFile,
        aps: parseAPSFile,
        obs: parseOBSFile
    };

    const fileNameMap = {
        sps: elements.spsFileName,
        vaps: elements.vapsFileName,
        rps: elements.rpsFileName,
        cog: elements.cogFileName,
        aps: elements.apsFileName
    };

    parseOrder.forEach(type => {
        if (grouped[type].length > 0) {
            const file = grouped[type][0]; // Use first file of each type
            parserMap[type](file.content);
            if (fileNameMap[type]) {
                fileNameMap[type].innerText = file.name;
                fileNameMap[type].style.color = 'var(--text-primary)';
            }
        }
    });

    // Build relational map after all parsing
    buildRelationalMap();

    // Show batch log
    displayBatchLog(filesData, unknowns);
}

function buildRelationalMap() {
    state.masterMap = new Map();

    function getOrCreate(lineName, pointNumber) {
        const key = `${lineName}-${pointNumber}`;
        if (!state.masterMap.has(key)) {
            state.masterMap.set(key, {
                key, lineName, pointNumber,
                sps: null, vaps: null, cog: null,
                aps: [], obsRecords: [],
                flags: {
                    missingFromField: false,
                    isVoid: false,
                    highOffset: false,
                    lowForce: false,
                    highDeviation: false
                }
            });
        }
        return state.masterMap.get(key);
    }

    // SPS
    state.spsPoints.forEach(p => {
        const rec = getOrCreate(p.lineName, p.pointNumber);
        rec.sps = { x: p.x, y: p.y, elevation: p.elevation };
    });

    // VAPS
    state.vapsPoints.forEach(g => {
        const rec = getOrCreate(g.lineName, g.pointNumber);
        rec.vaps = {
            avgX: g.avgX, avgY: g.avgY, avgElev: g.avgElev,
            distOffset: g.distOffset, elevDiff: g.elevDiff,
            vibCount: g.vibrators ? g.vibrators.length : 0
        };
    });

    // COG
    state.cogPoints.forEach(p => {
        const rec = getOrCreate(p.lineName, p.pointNumber);
        rec.cog = { cogState: p.cogState, deviation: p.deviation, elevation: p.elevation, x: p.x, y: p.y, pointIndex: p.pointIndex };
    });

    // APS
    state.apsRecords.forEach(r => {
        const rec = getOrCreate(r.lineName, r.pointNumber);
        rec.aps.push({
            vibNum: r.vibNum, drive: r.drive,
            avgPhase: r.avgPhase, avgDist: r.avgDist, avgForce: r.avgForce,
            stiffness: r.stiffness, viscosity: r.viscosity
        });
    });

    // OBS — store ALL records per point to capture voids
    state.obsRecords.forEach(r => {
        const ln = Number.isInteger(parseFloat(r.lineName)) ? parseInt(r.lineName).toString() : r.lineName;
        const pn = Number.isInteger(parseFloat(r.pointNumber)) ? parseInt(r.pointNumber).toString() : r.pointNumber;
        const rec = getOrCreate(ln, pn);
        rec.obsRecords.push({ comment: r.comment, recordType: r.recordType, deviation: r.deviation, cogState: r.cogState, pointIndex: r.pointIndex, elevation: r.elevation, easting: r.easting, northing: r.northing });
    });

    // Compute flags and sync cross-references
    state.masterMap.forEach(rec => {
        // --- Sync COG or OBS records back into VAPS points for tooltips & flags ---
        if (rec.vaps) {
            let bestDev = NaN, bestX = NaN, bestY = NaN, bestElev = NaN;

            // 1. Prefer specialized COG record if available
            if (rec.cog && !isNaN(rec.cog.deviation)) {
                bestDev = rec.cog.deviation;
                bestX = rec.cog.x;
                bestY = rec.cog.y;
                bestElev = rec.cog.elevation;
            } 
            // 2. Fall back to general OBS record
            else if (rec.obsRecords.length > 0) {
                const validObs = rec.obsRecords.find(o => !isNaN(parseFloat(o.deviation)));
                if (validObs) {
                    bestDev = parseFloat(validObs.deviation);
                    bestX = validObs.easting;
                    bestY = validObs.northing;
                    bestElev = validObs.elevation;
                }
            }

            if (!isNaN(bestDev)) {
                rec.vaps.distOffset = bestDev;
                
                // Update actual underlying VAPS point
                const origVapsGroup = state.vapsPoints.find(g => Number(g.lineName) === Number(rec.lineName) && Number(g.pointNumber) === Number(rec.pointNumber));
                if (origVapsGroup) {
                    origVapsGroup.distOffset = bestDev;
                    if (!isNaN(bestElev) && bestElev !== 0) origVapsGroup.spsElev = bestElev;
                    if (!isNaN(origVapsGroup.avgElev) && !isNaN(origVapsGroup.spsElev)) {
                        origVapsGroup.elevDiff = origVapsGroup.avgElev - origVapsGroup.spsElev;
                        rec.vaps.elevDiff = origVapsGroup.elevDiff;
                    }

                    // Update the Map Flag Location (COG) using precise Easting and Northing
                    if (!isNaN(bestX) && !isNaN(bestY) && bestX !== 0 && bestY !== 0) {
                        origVapsGroup.avgX = bestX;
                        origVapsGroup.avgY = bestY;
                        rec.vaps.avgX = bestX;
                        rec.vaps.avgY = bestY;
                    }
                }
            }
        }

        // Planned but not recorded
        if (rec.sps && !rec.vaps) rec.flags.missingFromField = true;
        // Void — check if ANY obs record for this point has void
        if (rec.obsRecords.length > 0) {
            const hasVoid = rec.obsRecords.some(o => o.comment && o.comment.toLowerCase().includes('void'));
            if (hasVoid) rec.flags.isVoid = true;
        }
        // High offset
        if (rec.vaps && !isNaN(rec.vaps.distOffset) && rec.vaps.distOffset > 5) rec.flags.highOffset = true;
        // Low force
        if (rec.aps.length > 0) {
            const avgForce = rec.aps.reduce((s, a) => s + a.avgForce, 0) / rec.aps.length;
            if (avgForce < 60) rec.flags.lowForce = true;
        }
        // High deviation
        if (rec.cog && !isNaN(rec.cog.deviation) && rec.cog.deviation > 5) rec.flags.highDeviation = true;
    });

    console.log(`[MasterMap] Built ${state.masterMap.size} unified records`);

    // Populate analysis tab
    populateAnalysisTab();
}

function displayBatchLog(filesData, unknowns) {
    const log = elements.batchLog;
    log.classList.remove('hidden');

    const counts = { sps: 0, vaps: 0, rps: 0, cog: 0, aps: 0, obs: 0 };
    counts.sps = state.spsPoints.length;
    counts.vaps = state.vapsPoints.length;
    counts.rps = state.rpsPoints.length;
    counts.cog = state.cogPoints.length;
    counts.aps = state.apsRecords.length;
    counts.obs = state.obsRecords.length;

    let html = '<div class="batch-log-title">Files Loaded</div>';

    filesData.forEach(f => {
        const badgeClass = f.type === 'unknown' ? 'unknown' : f.type;
        const label = f.type === 'unknown' ? '???' : f.type.toUpperCase();
        const count = counts[f.type] || 0;
        const statusText = f.type === 'unknown' ? 'Not recognized' : `${count.toLocaleString()} records`;
        const icon = f.type === 'unknown' ? '❌' : '✅';

        html += `<div class="batch-log-item">
            <span class="batch-badge ${badgeClass}">${label}</span>
            <span class="batch-filename">${f.name}</span>
            <span class="batch-status">${icon} ${statusText}</span>
        </div>`;
    });

    // Summary: master map stats
    if (state.masterMap.size > 0) {
        let missingCount = 0, voidCount = 0, highOffsetCount = 0;
        state.masterMap.forEach(rec => {
            if (rec.flags.missingFromField) missingCount++;
            if (rec.flags.isVoid) voidCount++;
            if (rec.flags.highOffset) highOffsetCount++;
        });

        html += `<div style="margin-top:6px; padding-top:6px; border-top:1px solid var(--border-color); font-size:0.7rem; color: var(--text-secondary)">`;
        html += `<strong style="color:var(--accent-color)">Linked Records:</strong> ${state.masterMap.size.toLocaleString()}`;
        if (missingCount > 0) html += ` · <span style="color:#ef4444">Missing: ${missingCount}</span>`;
        if (voidCount > 0) html += ` · <span style="color:#f59e0b">Void: ${voidCount}</span>`;
        if (highOffsetCount > 0) html += ` · <span style="color:#ef4444">High Offset: ${highOffsetCount}</span>`;
        html += '</div>';
    }

    log.innerHTML = html;
}

// ============ ANALYSIS TAB ============

let analysisCurrentFilter = 'all';

// Save/Load QC settings to localStorage
function saveQCSettings() {
    const settings = {
        projectName: elements.qcProjectName.value,
        peakPhase: elements.qcPeakPhase.value,
        peakDist: elements.qcPeakDist.value,
        driveMin: elements.qcDriveMin.value,
        driveMax: elements.qcDriveMax.value,
        distPct: elements.qcDistPct.value,
        sweepsPerPoint: elements.qcSweepsPerPoint.value
    };
    localStorage.setItem('seismic_qc_settings', JSON.stringify(settings));
}

function loadQCSettings() {
    try {
        const raw = localStorage.getItem('seismic_qc_settings');
        if (!raw) return;
        const s = JSON.parse(raw);
        if (s.projectName) { elements.qcProjectName.value = s.projectName; elements.projectNameDisplay.innerText = s.projectName; }
        if (s.peakPhase) elements.qcPeakPhase.value = s.peakPhase;
        if (s.peakDist) elements.qcPeakDist.value = s.peakDist;
        if (s.driveMin) elements.qcDriveMin.value = s.driveMin;
        if (s.driveMax) elements.qcDriveMax.value = s.driveMax;
        if (s.distPct) elements.qcDistPct.value = s.distPct;
        if (s.sweepsPerPoint) elements.qcSweepsPerPoint.value = s.sweepsPerPoint;
    } catch (e) { }
}

// Load settings on startup
loadQCSettings();

function getQCCriteria() {
    return {
        maxPeakPhase: parseFloat(elements.qcPeakPhase.value) || 12,
        maxPeakDist: parseFloat(elements.qcPeakDist.value) || 15,
        driveMin: parseFloat(elements.qcDriveMin.value) || 70,
        driveMax: parseFloat(elements.qcDriveMax.value) || 100,
        distTolerancePct: parseFloat(elements.qcDistPct.value) || 50,
        sweepsPerPoint: parseInt(elements.qcSweepsPerPoint.value) || 8
    };
}

// Evaluate a point's QC status based on its APS records
// Returns: { accepted: bool, reason: string, peakPhase, peakDist, avgDrive, distPct }
function evaluatePointQC(rec, criteria) {
    const result = { accepted: true, reason: 'OK', maxPeakPhase: NaN, maxPeakDist: NaN, avgDrive: NaN, distPct: NaN };

    if (rec.aps.length === 0) {
        result.reason = '—';
        return result; // No APS data, can't evaluate
    }

    // Get max values across all sweeps/vibs for this point
    let totalSweeps = rec.aps.length;
    let failedDistSweeps = 0;
    let maxPhase = 0;
    let maxDist = 0;
    let sumDrive = 0;
    let failReasons = [];

    rec.aps.forEach(a => {
        const absPeakPhase = Math.abs(a.avgPhase);
        if (absPeakPhase > maxPhase) maxPhase = absPeakPhase;
        if (a.avgDist > maxDist) maxDist = a.avgDist;
        sumDrive += a.drive;

        // Count sweeps where peak distortion exceeds threshold
        if (a.avgDist > criteria.maxPeakDist) {
            failedDistSweeps++;
        }
    });

    result.maxPeakPhase = maxPhase;
    result.maxPeakDist = maxDist;
    result.avgDrive = Math.round(sumDrive / totalSweeps);
    result.distPct = totalSweeps > 0 ? Math.round((failedDistSweeps / totalSweeps) * 100) : 0;

    // Check criteria
    if (maxPhase > criteria.maxPeakPhase) {
        result.accepted = false;
        failReasons.push('Phase');
    }

    if (result.distPct > criteria.distTolerancePct) {
        result.accepted = false;
        failReasons.push('Dist%');
    }

    if (result.avgDrive < criteria.driveMin || result.avgDrive > criteria.driveMax) {
        result.accepted = false;
        failReasons.push('Drive');
    }

    result.reason = result.accepted ? '✅ Accepted' : `❌ ${failReasons.join(', ')}`;
    return result;
}
// Removed legacy fixed populateAnalysisTab & populateAnalysisTable

// --- Settings Modal ---
elements.qcSettingsBtn?.addEventListener('click', () => {
    elements.settingsOverlay.classList.remove('hidden');
});

elements.settingsCloseBtn?.addEventListener('click', () => {
    elements.settingsOverlay.classList.add('hidden');
    saveQCSettings();
    
    // Auto re-analyze on settings close
    if (state.masterMap.size > 0) processMasterGridData();
});

// --- Analysis Dashboard Modal ---
elements.openDashboardBtn?.addEventListener('click', () => {
    document.getElementById('analysis-modal-overlay')?.classList.remove('hidden');
    if (state.spsPoints.length > 0 || (state.vapsPoints && state.vapsPoints.length > 0)) {
        processMasterGridData(); // Always re-evaluate QC with latest criteria
    }
});

elements.closeDashboardBtn?.addEventListener('click', () => {
    document.getElementById('analysis-modal-overlay')?.classList.add('hidden');
});

elements.settingsOverlay.addEventListener('click', (e) => {
    if (e.target === elements.settingsOverlay) {
        elements.settingsOverlay.classList.add('hidden');
    }
});

// Apply Criteria + project name
elements.qcApplyBtn.addEventListener('click', () => {
    // Update project name display
    const projName = elements.qcProjectName.value.trim();
    elements.projectNameDisplay.innerText = projName;

    // Save settings to localStorage
    saveQCSettings();

    // Re-evaluate analysis with new criteria
    if (state.masterMap.size > 0) {
        processMasterGridData();
    }

    // Close modal
    elements.settingsOverlay.classList.add('hidden');
});

// Analysis filter click handlers
document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        analysisCurrentFilter = btn.dataset.filter;
        populateAnalysisTable(analysisCurrentFilter);
    });
});

// ============ VAPS TAB ============

let vapsSortCol = null;
let vapsSortDir = 0; // 0 = none, 1 = asc, 2 = desc
let vapsIsAnalyzed = false;

function populateVapsTab() {
    const tbody = document.getElementById('vaps-detail-body');
    const hint = document.getElementById('vaps-tab-hint');
    const badge = document.getElementById('vaps-tab-badge');
    const lineFilter = document.getElementById('vaps-line-filter');
    const statsBar = document.getElementById('vaps-stats-bar');

    if (!state.vapsRawPoints || state.vapsRawPoints.length === 0) {
        hint.style.display = '';
        return;
    }
    hint.style.display = 'none';
    badge.innerText = state.vapsRawPoints.length.toLocaleString();

    // Populate line filter
    const lines = [...new Set(state.vapsRawPoints.map(p => p.lineName))].sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
    lineFilter.innerHTML = '<option value="all">All Lines</option>';
    lines.forEach(ln => {
        lineFilter.innerHTML += `<option value="${ln}">Line ${ln}</option>`;
    });

    // Hide stats and QC column initially
    statsBar.classList.add('hidden');
    document.getElementById('vaps-qc-col').classList.add('hidden');
    vapsIsAnalyzed = false;

    renderVapsTable();
}

function renderVapsTable() {
    const tbody = document.getElementById('vaps-detail-body');
    const lineFilter = document.getElementById('vaps-line-filter');
    const selectedLine = lineFilter.value;
    const searchStr = document.getElementById('vaps-searchbox') ? document.getElementById('vaps-searchbox').value.trim() : '';

    let data = [...state.vapsRawPoints];

    // Filter by line
    if (selectedLine !== 'all') {
        data = data.filter(p => p.lineName === selectedLine);
    }

    // Filter by search text (Line or Point)
    if (searchStr !== '') {
        const lowerSearch = searchStr.toLowerCase();
        data = data.filter(p => {
            return p.lineName.toLowerCase().includes(lowerSearch) ||
                p.pointNumber.toLowerCase().includes(lowerSearch);
        });
    }

    // Sort
    if (vapsSortCol && vapsSortDir > 0) {
        data.sort((a, b) => {
            let va = a[vapsSortCol];
            let vb = b[vapsSortCol];
            const na = parseFloat(va);
            const nb = parseFloat(vb);
            if (!isNaN(na) && !isNaN(nb)) {
                va = na; vb = nb;
            }
            if (va < vb) return vapsSortDir === 1 ? -1 : 1;
            if (va > vb) return vapsSortDir === 1 ? 1 : -1;
            return 0;
        });
    }

    tbody.innerHTML = '';
    data.forEach((p, index) => {
        let displayTime = p.timeStr ? String(p.timeStr).padStart(6, '0') : '';
        if (displayTime.length === 6) {
            displayTime = `${displayTime.substring(0, 2)}:${displayTime.substring(2, 4)}:${displayTime.substring(4, 6)}`;
        }

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${p.lineName}</td>
            <td>${p.pointNumber}</td>
            <td>${p.pointIndex || ''}</td>
            <td>${p.acquisitionNb || '\u2014'}</td>
            <td>${p.fleetNum || ''}</td>
            <td>${p.vibratorNum}</td>
            <td>${p.driveLevel || 0}</td>
            <td>${p.avgPhase || 0}</td>
            <td class="${p._badPhase ? 'vaps-cell-bad' : ''}">${p.peakPhase || 0}</td>
            <td>${p.avgDist || 0}</td>
            <td class="${p._badDist ? 'vaps-cell-bad' : ''}">${p.peakDist || 0}</td>
            <td>${p.avgForce || 0}</td>
            <td>${p.peakForce || 0}</td>
            <td>${p.dayOfYear || ''}</td>
            <td>${displayTime}</td>
            <td class="col-hidden">${p.x.toFixed(1)}</td>
            <td class="col-hidden">${p.y.toFixed(1)}</td>
            <td class="col-hidden">${!isNaN(p.elevation) ? p.elevation.toFixed(1) : '\u2014'}</td>
            <td class="col-hidden">${p.offsetInline || 0}</td>
            <td class="col-hidden">${p.offsetCrossline || 0}</td>
            ${vapsIsAnalyzed ? `<td class="${p._qcClass || ''}">${p._qcLabel || ''}</td>` : ''}
        `;
        if (p._rejected) tr.classList.add('vaps-row-rejected');

        // Multi-select logic
        if (state.vapsSelectedRows.has(index)) {
            tr.classList.add('vaps-row-selected');
        }

        tr.addEventListener('click', (e) => {
            if (e.shiftKey && state.vapsLastSelectedIndex !== -1) {
                // Range select
                const start = Math.min(index, state.vapsLastSelectedIndex);
                const end = Math.max(index, state.vapsLastSelectedIndex);
                state.vapsSelectedRows.clear();
                for (let i = start; i <= end; i++) {
                    state.vapsSelectedRows.add(i);
                }
            } else if (e.ctrlKey || e.metaKey) {
                // Toggle select
                if (state.vapsSelectedRows.has(index)) {
                    state.vapsSelectedRows.delete(index);
                } else {
                    state.vapsSelectedRows.add(index);
                    state.vapsLastSelectedIndex = index;
                }
            } else {
                // Single select
                state.vapsSelectedRows.clear();
                state.vapsSelectedRows.add(index);
                state.vapsLastSelectedIndex = index;
            }
            updateVapsSelectionUI(); // Update DOM classes directly instead of full re-render
        });

        tbody.appendChild(tr);
    });
}

function updateVapsSelectionUI() {
    const table = document.getElementById('vaps-detail-table');
    const rows = table.querySelectorAll('tbody tr');
    // Map existing rows to their data index (since they render in order of the filtered `data` array)
    // Note: If sorting is active, `data` is sorted. `state.vapsSelectedRows` stores the original index 
    // from vapsRawPoints or the filtered array index? 
    // Ah, `index` in the loop is the index of the `data` array currently being rendered.
    // So row index strictly matches `data` index.

    rows.forEach((tr, i) => {
        if (state.vapsSelectedRows.has(i)) {
            tr.classList.add('vaps-row-selected');
        } else {
            tr.classList.remove('vaps-row-selected');
        }
    });
}

function analyzeVapsTab() {
    const criteria = getQCCriteria();
    const statsBar = document.getElementById('vaps-stats-bar');
    const qcCol = document.getElementById('vaps-qc-col');

    // Show QC column
    qcCol.classList.remove('hidden');
    vapsIsAnalyzed = true;

    // Reset QC flags on raw points
    state.vapsRawPoints.forEach(p => { p._rejected = false; p._qcLabel = '\u2705'; p._qcClass = 'status-ok'; });

    // Group points: key = lineName-pointNumber
    const pointGroups = new Map();
    state.vapsRawPoints.forEach(p => {
        const key = `${p.lineName} -${p.pointNumber} `;
        if (!pointGroups.has(key)) {
            pointGroups.set(key, { lineName: p.lineName, pointNumber: p.pointNumber, records: [] });
        }
        pointGroups.get(key).records.push(p);
    });

    let validCount = 0;
    let rejPhaseCount = 0;
    let rejDistCount = 0;
    const validKeysByLine = {};
    const rejPhaseDetails = [];
    const rejDistDetails = [];

    pointGroups.forEach((group) => {
        const recs = group.records;
        let failedPhase = false;
        let failedDist = false;

        // Evaluate all sweeps for highlights unconditionally
        let distFailCount = 0;
        recs.forEach(r => {
            // Clear any previous cell flags
            r._badPhase = false;
            r._badDist = false;

            // Phase check: any sweep with peakPhase > max
            if (Math.abs(r.peakPhase) > criteria.maxPeakPhase) {
                r._badPhase = true;
            }
            // Distortion check: count sweeps with peakDist > max
            if (r.peakDist > criteria.maxPeakDist) {
                distFailCount++;
                r._badDist = true;
            }
        });

        // Rule: If point has repeated sweeps (total > ideal), it's ACCEPTED immediately
        if (recs.length <= criteria.sweepsPerPoint) {
            // If point is not repeated, check if we need to reject it
            // Did any sweep fail phase?
            failedPhase = recs.some(r => r._badPhase);

            // Distortion tolerance: if % of failing sweeps > tolerance, reject
            const distFailPct = recs.length > 0 ? (distFailCount / recs.length) * 100 : 0;
            if (distFailPct > criteria.distTolerancePct) {
                failedDist = true;
            }
        }

        // Mark records
        if (failedPhase || failedDist) {
            const reason = failedPhase ? '\u274C Ph' : '\u274C Dst';
            recs.forEach(r => {
                r._rejected = true;
                r._qcLabel = reason;
                r._qcClass = 'status-rejected';
            });
            if (failedPhase) {
                rejPhaseCount++;
                rejPhaseDetails.push(`L${group.lineName} P${group.pointNumber} `);
            }
            if (failedDist && !failedPhase) {
                rejDistCount++;
                rejDistDetails.push(`L${group.lineName} P${group.pointNumber} `);
            }
        } else {
            validCount++;
            if (!validKeysByLine[group.lineName]) validKeysByLine[group.lineName] = [];
            validKeysByLine[group.lineName].push(parseFloat(group.pointNumber) || 0);
        }
    });

    // Valid points range per line
    let validRangeText = '';
    Object.keys(validKeysByLine).sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0)).forEach(ln => {
        const pts = validKeysByLine[ln].sort((a, b) => a - b);
        validRangeText += `L${ln}: ${pts[0]} \u2192${pts[pts.length - 1]} `;
    });

    // Cancel Sweeps = total raw sweeps - (total unique points * ideal sweeps)
    // As per user rule: 3816 - (380 * 8) = 776
    const idealTotalSweeps = pointGroups.size * criteria.sweepsPerPoint;
    const cancelSweeps = state.vapsRawPoints.length - idealTotalSweeps;

    // Recording time estimate (Actual from timestamps)
    let minTimeMs = Infinity;
    let maxTimeMs = -Infinity;

    state.vapsRawPoints.forEach(r => {
        let ts = r.timeStr || '';
        if (ts === '000000' || !r.dayOfYear) return;
        ts = String(ts).padStart(6, '0');

        const doy = r.dayOfYear;
        const hh = parseInt(ts.substring(0, 2)) || 0;
        const mm = parseInt(ts.substring(2, 4)) || 0;
        const ss = parseInt(ts.substring(4, 6)) || 0;

        // Convert to absolute seconds for this year (ignoring exact year since we just need delta)
        const absoluteSeconds = (doy * 24 * 3600) + (hh * 3600) + (mm * 60) + ss;

        if (absoluteSeconds < minTimeMs) minTimeMs = absoluteSeconds;
        if (absoluteSeconds > maxTimeMs) maxTimeMs = absoluteSeconds;
    });

    let totalSeconds = 0;
    if (minTimeMs !== Infinity && maxTimeMs !== -Infinity && maxTimeMs >= minTimeMs) {
        totalSeconds = maxTimeMs - minTimeMs;
    } else {
        // Fallback to estimation if timestamps are invalid
        totalSeconds = state.vapsRawPoints.length * 20;
    }

    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const timeStr = hours > 0 ? `${hours}h ${mins} m` : `${mins} m`;

    // Update stats
    document.getElementById('vs-valid').innerText = validCount;
    document.getElementById('vs-valid-range').innerText = validRangeText.trim();
    document.getElementById('vs-rej-phase').innerText = rejPhaseCount;
    document.getElementById('vs-rej-dist').innerText = rejDistCount;
    document.getElementById('vs-cancel').innerText = Math.max(0, cancelSweeps);
    document.getElementById('vs-time').innerText = timeStr;

    // Show/Hide View All buttons and store data
    state.vapsRejPhaseDetails = rejPhaseDetails;
    state.vapsRejDistDetails = rejDistDetails;

    const phaseBtn = document.getElementById('vs-rej-phase-btn');
    const distBtn = document.getElementById('vs-rej-dist-btn');
    if (rejPhaseCount > 0) phaseBtn.classList.remove('hidden'); else phaseBtn.classList.add('hidden');
    if (rejDistCount > 0) distBtn.classList.remove('hidden'); else distBtn.classList.add('hidden');

    statsBar.classList.remove('hidden');

    renderVapsTable();
}

// VAPS line filter
document.getElementById('vaps-line-filter').addEventListener('change', () => {
    renderVapsTable();
});

// VAPS search box
const vapsSearch = document.getElementById('vaps-searchbox');
if (vapsSearch) {
    vapsSearch.addEventListener('input', () => {
        renderVapsTable();
    });
}

// VAPS Analyze button
document.getElementById('vaps-analyze-btn').addEventListener('click', () => {
    analyzeVapsTab();
});

// VAPS sortable headers (3-click: asc → desc → none)
document.querySelectorAll('#vaps-detail-table .sortable').forEach(th => {
    th.addEventListener('click', () => {
        const col = th.dataset.col;
        if (vapsSortCol === col) {
            vapsSortDir = (vapsSortDir + 1) % 3;
        } else {
            vapsSortCol = col;
            vapsSortDir = 1;
        }

        // Update header classes
        document.querySelectorAll('#vaps-detail-table .sortable').forEach(h => {
            h.classList.remove('sort-asc', 'sort-desc');
        });
        if (vapsSortDir === 1) th.classList.add('sort-asc');
        else if (vapsSortDir === 2) th.classList.add('sort-desc');

        renderVapsTable();
    });
});

// VAPS Column Toggle
const vapsColToggleBtn = document.getElementById('vaps-col-toggle-btn');
const vapsColDropdown = document.getElementById('vaps-col-dropdown');

vapsColToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    vapsColDropdown.classList.toggle('hidden');
});

document.addEventListener('click', (e) => {
    if (!vapsColDropdown.contains(e.target) && e.target !== vapsColToggleBtn) {
        vapsColDropdown.classList.add('hidden');
    }
});

vapsColDropdown.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.addEventListener('change', () => {
        const colIdx = parseInt(cb.dataset.colIdx);
        const table = document.getElementById('vaps-detail-table');
        // Toggle header
        const ths = table.querySelectorAll('thead th');
        if (ths[colIdx]) {
            ths[colIdx].classList.toggle('col-hidden', !cb.checked);
        }
        // Toggle body cells
        table.querySelectorAll('tbody tr').forEach(tr => {
            const tds = tr.querySelectorAll('td');
            if (tds[colIdx]) {
                tds[colIdx].classList.toggle('col-hidden', !cb.checked);
            }
        });
    });
});

// VAPS Vibrator Warnings Modal Logic
const vapsWarningsBtn = document.getElementById('vaps-warnings-btn');
const vapsWarningsOverlay = document.getElementById('vaps-warnings-overlay');
const vapsWarningsCloseBtn = document.getElementById('vaps-warnings-close-btn');

if(vapsWarningsBtn) {
    vapsWarningsBtn.addEventListener('click', () => {
        buildVapsWarningsTable();
        vapsWarningsOverlay.classList.remove('hidden');
    });
}

if(vapsWarningsCloseBtn) {
    vapsWarningsCloseBtn.addEventListener('click', () => {
        vapsWarningsOverlay.classList.add('hidden');
    });
}

function buildVapsWarningsTable() {
    const sidebar = document.getElementById('vaps-warnings-sidebar');
    const totalBadge = document.getElementById('vaps-warnings-total');
    if(!sidebar) return;
    
    sidebar.innerHTML = '';
    
    // Group and sum warnings by vibrator number
    const vibStats = new Map();
    
    state.vapsRawPoints.forEach(rec => {
        const vibNum = rec.vibratorNum || "?";
        if (!vibStats.has(vibNum)) {
            vibStats.set(vibNum, {
                m1:0, m2:0, m3:0,
                p1:0, p2:0, p3:0, p4:0, p5:0, p6:0,
                fOL:0, pOL:0, mOL:0, vOL:0, eOL:0,
                total:0
            });
        }
        
        const stats = vibStats.get(vibNum);
        
        let hasWarn = false;
        
        if (rec.warnM1 === 'W') { stats.m1++; hasWarn = true; }
        if (rec.warnM2 === 'W') { stats.m2++; hasWarn = true; }
        if (rec.warnM3 === 'W') { stats.m3++; hasWarn = true; }
        
        if (rec.warnP1 === 'W') { stats.p1++; hasWarn = true; }
        if (rec.warnP2 === 'W') { stats.p2++; hasWarn = true; }
        if (rec.warnP3 === 'W') { stats.p3++; hasWarn = true; }
        if (rec.warnP4 === 'W') { stats.p4++; hasWarn = true; }
        if (rec.warnP5 === 'W') { stats.p5++; hasWarn = true; }
        if (rec.warnP6 === 'W') { stats.p6++; hasWarn = true; }
        
        if (rec.warnForce === 'F') { stats.fOL++; hasWarn = true; }
        if (rec.warnPressure === 'P') { stats.pOL++; hasWarn = true; }
        if (rec.warnMass === 'M') { stats.mOL++; hasWarn = true; }
        if (rec.warnValve === 'V') { stats.vOL++; hasWarn = true; }
        if (rec.warnExcitation === 'E') { stats.eOL++; hasWarn = true; }
        
        if(hasWarn) {
            stats.total++;
        }
    });

    const sortedVibs = Array.from(vibStats.keys()).sort((a,b) => String(a).localeCompare(String(b), undefined, {numeric: true}));
    totalBadge.innerText = `${sortedVibs.length} Vibs`;

    if(sortedVibs.length === 0) {
        sidebar.innerHTML = `<div style="padding: 15px; color: var(--text-secondary); text-align: center;">No Vibrator Data Available</div>`;
        return;
    }

    const hsMass = document.querySelector('button[slot="hotspot-mass"]');
    const hsPlate = document.querySelector('button[slot="hotspot-plate"]');
    const hsOverload = document.querySelector('button[slot="hotspot-overload"]');
    
    const countMass = document.getElementById('hs-count-mass');
    const countPlate = document.getElementById('hs-count-plate');
    const countOverload = document.getElementById('hs-count-overload');
    const banner = document.getElementById('vaps-warnings-stats-banner');

    let firstBtn = null;

    sortedVibs.forEach(vib => {
        const stats = vibStats.get(vib);
        const btn = document.createElement('div');
        btn.className = 'vib-list-btn';
        
        // Count groupings
        const massErrs = stats.m1 + stats.m2 + stats.m3 + stats.mOL;
        const plateErrs = stats.p1 + stats.p2 + stats.p3 + stats.p4 + stats.p5 + stats.p6;
        const olErrs = stats.fOL + stats.pOL + stats.vOL + stats.eOL; // mOL is moved to mass

        btn.innerHTML = `
            <span>Vib ${vib}</span>
            <span style="font-size: 0.8rem; padding: 2px 6px; border-radius: 10px; background: ${stats.total > 0 ? '#ef4444' : 'rgba(255,255,255,0.1)'}; color: white;">
                ${stats.total} Err
            </span>
        `;
        
        btn.addEventListener('click', () => {
            // Unset active
            document.querySelectorAll('.vib-list-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            // Update Banner
            banner.innerHTML = `Viewing Footprint for <span style="color: white; font-size: 1.2em;">Vib ${vib}</span> (${stats.total} total flags)`;

            // Update Hotspots
            if(massErrs > 0 && hsMass) {
                hsMass.classList.remove('hidden'); countMass.innerText = massErrs;
            } else if (hsMass) hsMass.classList.add('hidden');

            if(plateErrs > 0 && hsPlate) {
                hsPlate.classList.remove('hidden'); countPlate.innerText = plateErrs;
            } else if (hsPlate) hsPlate.classList.add('hidden');

            // Draw Custom HUD on Canvas
            drawWarningsHUD(stats);
        });

        sidebar.appendChild(btn);
        if(!firstBtn) firstBtn = btn;
    });

    // Auto-click first vibrator
    if(firstBtn) firstBtn.click();
    
    // Canvas Resize Observer
    const canvas = document.getElementById('vaps-warnings-canvas');
    if(canvas && !canvas.dataset.observing) {
        canvas.dataset.observing = "true";
        new ResizeObserver(() => {
            const activeBtn = sidebar.querySelector('.vib-list-btn.active');
            if(activeBtn) activeBtn.click(); // Re-trigger draw on resize
        }).observe(canvas.parentElement);
    }
}

// Custom High-Tech Canvas HUD logic
function drawWarningsHUD(stats) {
    const canvas = document.getElementById('vaps-warnings-canvas');
    if(!canvas) return;
    
    // Setup high DPI canvas
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    const ctx = canvas.getContext('2d');
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    ctx.clearRect(0, 0, rect.width, rect.height);
    
    const boxes = [
        { label: "FORCE OVERLOAD", val: stats.fOL, color: stats.fOL > 0 ? '#ef4444' : '#1e293b' },
        { label: "PRESSURE OVERLOAD", val: stats.pOL, color: stats.pOL > 0 ? '#ef4444' : '#1e293b' },
        { label: "VALVE OVERLOAD", val: stats.vOL, color: stats.vOL > 0 ? '#f59e0b' : '#1e293b' },
        { label: "EXCITATION ERROR", val: stats.eOL, color: stats.eOL > 0 ? '#f59e0b' : '#1e293b' }
    ];

    // Layout configuration
    const width = 160;
    const height = 60;
    const gapX = 20;
    const gapY = 20;
    
    // Draw top-right cluster
    const startX = rect.width - width - gapX;
    let currentY = gapY;

    ctx.font = 'bold 10px monospace';
    ctx.lineJoin = 'round';

    boxes.forEach(box => {
        // Draw cyber-box background
        ctx.fillStyle = box.color === '#1e293b' ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.8)';
        ctx.strokeStyle = box.color;
        ctx.lineWidth = 1;

        // Custom path with cut corner
        ctx.beginPath();
        ctx.moveTo(startX, currentY);
        ctx.lineTo(startX + width - 10, currentY);
        ctx.lineTo(startX + width, currentY + 10);
        ctx.lineTo(startX + width, currentY + height);
        ctx.lineTo(startX, currentY + height);
        ctx.closePath();
        
        ctx.fill();
        ctx.stroke();

        // Draw structural accent block
        ctx.fillStyle = box.color;
        ctx.fillRect(startX, currentY, 4, height);

        // Text Content
        ctx.fillStyle = box.color === '#1e293b' ? '#64748b' : '#ffffff';
        ctx.fillText(box.label, startX + 15, currentY + 20);
        
        ctx.font = 'bold 24px monospace';
        ctx.fillStyle = box.color === '#1e293b' ? '#64748b' : box.color;
        ctx.fillText(box.val, startX + 15, currentY + 48);
        ctx.font = 'bold 10px monospace'; // reset

        // Draw crosshair accent
        if(box.color !== '#1e293b') {
            ctx.beginPath();
            ctx.moveTo(startX + width - 15, currentY + height - 10);
            ctx.lineTo(startX + width - 5, currentY + height - 10);
            ctx.moveTo(startX + width - 10, currentY + height - 15);
            ctx.lineTo(startX + width - 10, currentY + height - 5);
            ctx.strokeStyle = box.color;
            ctx.stroke();
        }

        currentY += height + gapY;
    });
}

// ============ PARSERS ============

// ---- SPS Parser ----
function parseSPSFile(fileContent) {
    const lines = fileContent.split('\n');
    const points = [];
    const localLinesMap = new Map();
    state.bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

    lines.forEach(line => {
        if (line.startsWith('S') || line.startsWith('R')) {
            try {
                const lineStr = line.substring(1, 11).trim();
                const pointStr = line.substring(11, 21).trim();
                const lineName = Number.isInteger(parseFloat(lineStr)) ? parseInt(lineStr).toString() : lineStr;
                const pointNumber = Number.isInteger(parseFloat(pointStr)) ? parseInt(pointStr).toString() : pointStr;
                const easting = parseFloat(line.substring(46, 55).trim());
                const northing = parseFloat(line.substring(55, 65).trim());
                const elevation = parseFloat(line.substring(65, 71).trim());

                if (!isNaN(easting) && !isNaN(northing)) {
                    const point = { lineName, pointNumber, x: easting, y: northing, elevation };
                    points.push(point);

                    if (!localLinesMap.has(lineName)) {
                        localLinesMap.set(lineName, []);
                    }
                    localLinesMap.get(lineName).push(point);

                    if (easting < state.bounds.minX) state.bounds.minX = easting;
                    if (easting > state.bounds.maxX) state.bounds.maxX = easting;
                    if (northing < state.bounds.minY) state.bounds.minY = northing;
                    if (northing > state.bounds.maxY) state.bounds.maxY = northing;
                }
            } catch (e) { }
        }
    });

    state.spsPoints = points;
    state.linesMap = localLinesMap;
    elements.spsCount.innerText = points.length.toLocaleString();
    fitToScreen();
}

// ---- VAPS Parser ----
function parseVAPSFile(fileContent) {
    const lines = fileContent.split('\n');
    const validPointsMap = new Map();
    const rawPoints = [];

    // Phase 1: Read all records with Acquisition Number
    const allRecords = [];

    lines.forEach(line => {
        if (line.startsWith('A')) {
            try {
                // H26 column positions (1-indexed in spec, 0-indexed in substring)
                const lineStr = line.substring(1, 17).trim();                    // cols 2-17
                const pointStr = line.substring(17, 25).trim();                  // cols 18-25
                const lineName = Number.isInteger(parseFloat(lineStr)) ? parseInt(lineStr).toString() : lineStr;
                const pointNumber = Number.isInteger(parseFloat(pointStr)) ? parseInt(pointStr).toString() : pointStr;
                const pointIndex = parseInt(line.substring(25, 26).trim()) || 1;                // col 26
                const fleetNum = line.substring(26, 27).trim();                  // col 27
                const vibratorNum = line.substring(27, 29).trim() || "?";        // cols 28-29
                const driveLevel = parseFloat(line.substring(29, 32).trim()) || 0;  // cols 30-32
                const avgPhase = parseFloat(line.substring(32, 36).trim()) || 0;    // cols 33-36
                const peakPhase = parseFloat(line.substring(36, 40).trim()) || 0;   // cols 37-40
                const avgDist = parseFloat(line.substring(40, 42).trim()) || 0;     // cols 41-42
                const peakDist = parseFloat(line.substring(42, 44).trim()) || 0;    // cols 43-44
                const avgForce = parseFloat(line.substring(44, 46).trim()) || 0;    // cols 45-46
                const peakForce = parseFloat(line.substring(46, 49).trim()) || 0;   // cols 47-49
                const eastingStr = line.substring(55, 64).trim();                // cols 56-64
                const northingStr = line.substring(64, 74).trim();               // cols 65-74
                const elevationStr = line.substring(74, 80).trim();              // cols 75-80
                const offsetInline = parseFloat(line.substring(80, 83).trim()) || 0;  // cols 81-83
                const offsetCrossline = parseFloat(line.substring(83, 86).trim()) || 0; // cols 84-86
                const acquisitionNb = line.length >= 88 ? parseInt(line.substring(86, 88).trim()) || 0 : 0; // cols 87-88

                // Hardware Warnings (Cols 91-110)
                const warnM1 = line.length >= 94 ? line.substring(93, 94) : ' ';
                const warnM2 = line.length >= 95 ? line.substring(94, 95) : ' ';
                const warnM3 = line.length >= 96 ? line.substring(95, 96) : ' ';
                const warnP1 = line.length >= 100 ? line.substring(99, 100) : ' ';
                const warnP2 = line.length >= 101 ? line.substring(100, 101) : ' ';
                const warnP3 = line.length >= 102 ? line.substring(101, 102) : ' ';
                const warnP4 = line.length >= 103 ? line.substring(102, 103) : ' ';
                const warnP5 = line.length >= 104 ? line.substring(103, 104) : ' ';
                const warnP6 = line.length >= 105 ? line.substring(104, 105) : ' ';
                const warnForce = line.length >= 106 ? line.substring(105, 106) : ' ';
                const warnPressure = line.length >= 107 ? line.substring(106, 107) : ' ';
                const warnMass = line.length >= 108 ? line.substring(107, 108) : ' ';
                const warnValve = line.length >= 109 ? line.substring(108, 109) : ' ';
                const warnExcitation = line.length >= 110 ? line.substring(109, 110) : ' ';

                // Time fields
                const dayOfYear = line.length >= 120 ? parseInt(line.substring(117, 120).trim()) || 0 : 0; // cols 118-120
                const timeStr = line.length >= 126 ? line.substring(120, 126).trim() : '000000'; // cols 121-126

                const id = `${lineName} -${pointNumber} `;
                const easting = parseFloat(eastingStr);
                const northing = parseFloat(northingStr);
                const elevation = parseFloat(elevationStr);

                if (!isNaN(easting) && !isNaN(northing)) {
                    allRecords.push({
                        id, lineName, pointNumber, pointIndex, fleetNum, vibratorNum, acquisitionNb,
                        driveLevel, avgPhase, peakPhase, avgDist, peakDist, avgForce, peakForce,
                        x: easting, y: northing, elevation,
                        offsetInline, offsetCrossline,
                        dayOfYear, timeStr,
                        warnM1, warnM2, warnM3,
                        warnP1, warnP2, warnP3, warnP4, warnP5, warnP6,
                        warnForce, warnPressure, warnMass, warnValve, warnExcitation
                    });
                }
            } catch (e) { }
        }
    });

    // Phase 2 skipped: User requested to keep ALL records (including repeated acquisitions)
    // so they appear in the table and are counted in stats.

    // Phase 3: Group into points using allRecords directly
    allRecords.forEach(rec => {
        let spsElevation = NaN;
        let spsPoint = null;
        if (state.spsPoints && state.spsPoints.length > 0) {
            spsPoint = state.spsPoints.find(p => p.lineName === rec.lineName && p.pointNumber === rec.pointNumber);
            if (spsPoint && !isNaN(spsPoint.elevation)) {
                spsElevation = spsPoint.elevation;
            }
        }

        let vapsGroup = validPointsMap.get(rec.id);
        if (!vapsGroup) {
            vapsGroup = {
                id: rec.id, lineName: rec.lineName, pointNumber: rec.pointNumber,
                vibrators: [],
                avgX: 0, avgY: 0, avgElev: 0,
                distOffset: NaN, elevDiff: NaN,
                spsX: spsPoint ? spsPoint.x : NaN,
                spsY: spsPoint ? spsPoint.y : NaN,
                spsElev: spsElevation
            };
            validPointsMap.set(rec.id, vapsGroup);
        }

        const vibratorData = {
            id: rec.id, x: rec.x, y: rec.y,
            lineName: rec.lineName, pointNumber: rec.pointNumber, pointIndex: rec.pointIndex,
            fleetNum: rec.fleetNum, vibratorNum: rec.vibratorNum, elevation: rec.elevation,
            acquisitionNb: rec.acquisitionNb,
            driveLevel: rec.driveLevel, avgPhase: rec.avgPhase, peakPhase: rec.peakPhase,
            avgDist: rec.avgDist, peakDist: rec.peakDist, avgForce: rec.avgForce, peakForce: rec.peakForce,
            offsetInline: rec.offsetInline, offsetCrossline: rec.offsetCrossline,
            dayOfYear: rec.dayOfYear, timeStr: rec.timeStr,
            warnM1: rec.warnM1, warnM2: rec.warnM2, warnM3: rec.warnM3,
            warnP1: rec.warnP1, warnP2: rec.warnP2, warnP3: rec.warnP3, warnP4: rec.warnP4, warnP5: rec.warnP5, warnP6: rec.warnP6,
            warnForce: rec.warnForce, warnPressure: rec.warnPressure, warnMass: rec.warnMass, warnValve: rec.warnValve, warnExcitation: rec.warnExcitation
        };
        vapsGroup.vibrators.push(vibratorData);
        rawPoints.push(vibratorData);
    });

    // Phase 4: Compute averages per group
    validPointsMap.forEach(group => {
        if (group.vibrators.length > 0) {
            let sumX = 0, sumY = 0, sumElev = 0;
            let elevCount = 0;
            group.vibrators.forEach(v => {
                sumX += v.x;
                sumY += v.y;
                if (!isNaN(v.elevation)) { sumElev += v.elevation; elevCount++; }
            });
            group.avgX = sumX / group.vibrators.length;
            group.avgY = sumY / group.vibrators.length;
            group.avgElev = elevCount > 0 ? (sumElev / elevCount) : NaN;

            // 1. Try to get sps Elev and Deviation from COG or OBS if available
            let bestDev = NaN, bestX = NaN, bestY = NaN, bestElev = NaN;

            if (state.cogPoints && state.cogPoints.length > 0) {
                const cogMatch = state.cogPoints.find(c => Number(c.lineName) === Number(group.lineName) && Number(c.pointNumber) === Number(group.pointNumber));
                if (cogMatch && !isNaN(cogMatch.deviation)) {
                    bestDev = cogMatch.deviation;
                    bestX = cogMatch.x;
                    bestY = cogMatch.y;
                    bestElev = cogMatch.elevation;
                }
            }

            if (isNaN(bestDev) && state.obsRecords && state.obsRecords.length > 0) {
                const obsMatch = state.obsRecords.find(o => Number(o.lineName) === Number(group.lineName) && Number(o.pointNumber) === Number(group.pointNumber));
                if (obsMatch && !isNaN(parseFloat(obsMatch.deviation))) {
                    bestDev = parseFloat(obsMatch.deviation);
                    bestX = obsMatch.easting;
                    bestY = obsMatch.northing;
                    bestElev = obsMatch.elevation;
                }
            }

            if (!isNaN(bestDev)) {
                group.distOffset = bestDev;
                if (!isNaN(bestElev) && bestElev !== 0 && isNaN(group.spsElev)) {
                    group.spsElev = bestElev;
                }
                // Update Map Flag Location (COG) using explicit Easting and Northing
                if (!isNaN(bestX) && !isNaN(bestY) && bestX !== 0 && bestY !== 0) {
                    group.avgX = bestX;
                    group.avgY = bestY;
                }
            }

            // 2. Fallback to manual calculation if OBS deviation was not found
            if (isNaN(group.distOffset) && !isNaN(group.spsX) && !isNaN(group.spsY)) {
                group.distOffset = Math.hypot(group.avgX - group.spsX, group.avgY - group.spsY);
            }
            if (!isNaN(group.avgElev) && !isNaN(group.spsElev)) {
                group.elevDiff = group.avgElev - group.spsElev;
            }
        }
    });

    state.vapsPoints = Array.from(validPointsMap.values());
    state.vapsRawPoints = rawPoints;
    state.vapsAllRecordsCount = allRecords.length;

    state.vapsRawPoints.forEach(rp => {
        rp.groupData = validPointsMap.get(rp.id);
    });

    elements.vapsCount.innerText = state.vapsPoints.length.toLocaleString();
    populateVapsTab();

    if (state.spsPoints.length > 0) {
        render();
    } else if (rawPoints.length > 0) {
        state.bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
        rawPoints.forEach(p => {
            if (p.x < state.bounds.minX) state.bounds.minX = p.x;
            if (p.x > state.bounds.maxX) state.bounds.maxX = p.x;
            if (p.y < state.bounds.minY) state.bounds.minY = p.y;
            if (p.y > state.bounds.maxY) state.bounds.maxY = p.y;
        });
        fitToScreen();
    }
}

// ---- RPS (Receiver Points) Parser ----
function parseRPSFile(fileContent) {
    const lines = fileContent.split('\n');
    const points = [];
    const localLinesMap = new Map();

    lines.forEach(line => {
        if (line.startsWith('R')) {
            try {
                const lineStr = line.substring(1, 11).trim();
                const pointStr = line.substring(11, 21).trim();
                const lineName = Number.isInteger(parseFloat(lineStr)) ? parseInt(lineStr).toString() : lineStr;
                const pointNumber = Number.isInteger(parseFloat(pointStr)) ? parseInt(pointStr).toString() : pointStr;
                const easting = parseFloat(line.substring(46, 55).trim());
                const northing = parseFloat(line.substring(55, 65).trim());
                const elevation = parseFloat(line.substring(65, 71).trim());

                if (!isNaN(easting) && !isNaN(northing)) {
                    const point = { lineName, pointNumber, x: easting, y: northing, elevation };
                    points.push(point);

                    if (!localLinesMap.has(lineName)) localLinesMap.set(lineName, []);
                    localLinesMap.get(lineName).push(point);

                    // Extend bounds
                    if (easting < state.bounds.minX) state.bounds.minX = easting;
                    if (easting > state.bounds.maxX) state.bounds.maxX = easting;
                    if (northing < state.bounds.minY) state.bounds.minY = northing;
                    if (northing > state.bounds.maxY) state.bounds.maxY = northing;
                }
            } catch (e) { }
        }
    });

    state.rpsPoints = points;
    state.rpsLinesMap = localLinesMap;
    elements.rpsCount.innerText = points.length.toLocaleString();
    render();
}

// ---- COG Parser ----
const COG_STATES = ['No COG', 'Estimated', 'Est. Radial', 'Actual', 'Radial Err', 'Missing Pos', 'Inaccurate', 'Natural'];

function parseCOGFile(fileContent) {
    const lines = fileContent.split('\n');
    const points = [];

    lines.forEach(line => {
        if (line.startsWith('C')) {
            try {
                const lineStr = line.substring(1, 17).trim();
                const pointStr = line.substring(17, 25).trim();
                const lineName = Number.isInteger(parseFloat(lineStr)) ? parseInt(lineStr).toString() : lineStr;
                const pointNumber = Number.isInteger(parseFloat(pointStr)) ? parseInt(pointStr).toString() : pointStr;
                const pointIndex = parseInt(line.substring(25, 26).trim()) || 1;
                const cogStateNum = parseInt(line.substring(27, 28).trim());
                const cogState = COG_STATES[cogStateNum] || `State ${cogStateNum} `;
                const easting = parseFloat(line.substring(29, 38).trim());
                const northing = parseFloat(line.substring(39, 49).trim());
                const elevation = parseFloat(line.substring(50, 56).trim());
                const deviation = parseFloat(line.substring(59, 69).trim());

                if (!isNaN(easting) && !isNaN(northing)) {
                    points.push({
                        lineName, pointNumber, pointIndex,
                        cogState, cogStateNum,
                        x: easting, y: northing, elevation, deviation
                    });
                }
            } catch (e) { }
        }
    });

    state.cogPoints = points;
    elements.cogCount.innerText = points.length.toLocaleString();
    populateCogTab();
    render();
}

// ---- COG Tab Population Logic ----
let cogCurrentFilter = 'all';
let cogSortCol = 'lineName';
let cogSortAsc = true;

function populateCogTab() {
    if (state.cogPoints.length === 0) return;

    // Update Line Filter Dropdown
    const filterSelect = document.getElementById('cog-line-filter');
    const currentVal = filterSelect.value;
    filterSelect.innerHTML = '<option value="all">All Lines</option>';
    
    const lines = [...new Set(state.cogPoints.map(p => p.lineName))].sort((a, b) => parseFloat(a) - parseFloat(b));
    lines.forEach(line => {
        const opt = document.createElement('option');
        opt.value = line;
        opt.innerText = `Line ${line}`;
        filterSelect.appendChild(opt);
    });
    
    // Restore filter if it still exists
    if (lines.includes(currentVal)) {
        filterSelect.value = currentVal;
        cogCurrentFilter = currentVal;
    } else {
        filterSelect.value = 'all';
        cogCurrentFilter = 'all';
    }

    renderCogTable();
}

function renderCogTable() {
    const tbody = document.getElementById('cog-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    const searchStr = document.getElementById('cog-searchbox').value.toLowerCase();
    
    let filtered = state.cogPoints.filter(p => {
        if (cogCurrentFilter !== 'all' && p.lineName !== cogCurrentFilter) return false;
        if (searchStr) {
            return p.lineName.toLowerCase().includes(searchStr) || p.pointNumber.toLowerCase().includes(searchStr);
        }
        return true;
    });

    // Update Stats
    let total = filtered.length;
    let actualCount = 0;
    let estCount = 0;
    let missingCount = 0;

    filtered.forEach(p => {
        if (p.cogStateNum === 3) actualCount++;
        else if (p.cogStateNum === 1 || p.cogStateNum === 2) estCount++;
        else if (p.cogStateNum === 5 || p.cogStateNum === 6) missingCount++;
    });

    document.getElementById('cog-tab-badge').innerText = total.toLocaleString();
    document.getElementById('cs-total').innerText = total.toLocaleString();
    document.getElementById('cs-actual').innerText = actualCount.toLocaleString();
    document.getElementById('cs-estimated').innerText = estCount.toLocaleString();
    document.getElementById('cs-missing').innerText = missingCount.toLocaleString();

    document.getElementById('cog-stats-bar').classList.remove('hidden');

    // Sort
    filtered.sort((a, b) => {
        let valA = a[cogSortCol];
        let valB = b[cogSortCol];

        if (cogSortCol === 'lineName' || cogSortCol === 'pointNumber') {
            valA = parseFloat(valA) || 0;
            valB = parseFloat(valB) || 0;
        }

        if (valA < valB) return cogSortAsc ? -1 : 1;
        if (valA > valB) return cogSortAsc ? 1 : -1;
        return 0;
    });

    // Render Rows (capped for performance)
    const renderLimit = Math.min(filtered.length, 1000);
    for (let i = 0; i < renderLimit; i++) {
        const p = filtered[i];
        const tr = document.createElement('tr');

        // State coloring
        let stateColor = '';
        if (p.cogStateNum === 3) stateColor = '#10b981'; // Green for actual
        else if (p.cogStateNum === 1 || p.cogStateNum === 2) stateColor = '#f59e0b'; // Amber for estimated
        else if (p.cogStateNum === 5 || p.cogStateNum === 6) stateColor = '#ef4444'; // Red for missing/bad

        const devColor = (p.deviation > 5) ? '#ef4444' : '#10b981';

        tr.innerHTML = `
            <td>${p.lineName}</td>
            <td>${p.pointNumber}</td>
            <td style="color: ${p.pointIndex > 1 ? '#f59e0b' : 'inherit'}">${p.pointIndex}</td>
            <td style="color: ${stateColor}; font-weight: 600;">${p.cogState}</td>
            <td>${p.x.toFixed(2)}</td>
            <td>${p.y.toFixed(2)}</td>
            <td>${p.elevation.toFixed(1)}</td>
            <td style="color: ${devColor}"><strong>${p.deviation.toFixed(2)}</strong></td>
        `;
        
        tr.addEventListener('click', () => {
             document.querySelectorAll('#cog-table-body tr').forEach(r => r.classList.remove('selected'));
             tr.classList.add('selected');
             
             // Auto-zoom map
             if (elements.appContainer.classList.contains('map-hidden')) {
                 elements.appContainer.classList.remove('map-hidden');
                 setTimeout(() => resizeCanvas(), 300);
             }
             
             state.camera.x = p.x;
             state.camera.y = p.y;
             state.camera.zoom = 5;
             state.searchedPoint = { x: p.x, y: p.y };
             render();
        });

        tbody.appendChild(tr);
    }
}

// ---- APS (Vibrator Attributes) Parser ----
function parseAPSFile(fileContent) {
    const lines = fileContent.split('\n');
    const records = [];

    lines.forEach(line => {
        if (line.startsWith('A')) {
            try {
                const lineStr = line.substring(1, 17).trim();
                const pointStr = line.substring(17, 25).trim();
                const lineName = Number.isInteger(parseFloat(lineStr)) ? parseInt(lineStr).toString() : lineStr;
                const pointNumber = Number.isInteger(parseFloat(pointStr)) ? parseInt(pointStr).toString() : pointStr;
                const pointIndex = parseInt(line.substring(25, 26).trim()) || 1;
                const fleetNum = line.substring(26, 27).trim();
                const vibNum = line.substring(27, 29).trim();
                const drive = parseInt(line.substring(29, 32).trim()) || 0;
                const avgPhase = parseInt(line.substring(32, 36).trim()) || 0;
                const peakPhase = parseInt(line.substring(36, 40).trim()) || 0;
                const avgDist = parseInt(line.substring(40, 42).trim()) || 0;
                const peakDist = parseInt(line.substring(42, 44).trim()) || 0;
                const avgForce = parseInt(line.substring(44, 46).trim()) || 0;
                const peakForce = parseInt(line.substring(46, 49).trim()) || 0;
                const stiffness = parseInt(line.substring(49, 52).trim()) || 0;
                const viscosity = parseInt(line.substring(52, 55).trim()) || 0;
                const easting = parseFloat(line.substring(55, 64).trim());
                const northing = parseFloat(line.substring(64, 74).trim());
                const elevation = parseFloat(line.substring(74, 80).trim());

                records.push({
                    lineName, pointNumber, pointIndex, fleetNum, vibNum,
                    drive, avgPhase, peakPhase, avgDist, peakDist,
                    avgForce, peakForce, stiffness, viscosity,
                    x: easting, y: northing, elevation
                });
            } catch (e) { }
        }
    });

    state.apsRecords = records;
    elements.apsCountBadge.innerText = records.length;
    populateApsTab();
    render();
}

// APS line filter
document.getElementById('aps-line-filter')?.addEventListener('change', () => {
    renderApsTable();
});

// APS search box
const apsSearch = document.getElementById('aps-searchbox');
if (apsSearch) {
    apsSearch.addEventListener('input', () => {
        renderApsTable();
    });
}

// APS Analyze button
document.getElementById('aps-analyze-btn')?.addEventListener('click', () => {
    analyzeApsTab();
});

// APS sortable headers (3-click: asc → desc → none)
document.querySelectorAll('#qc-table .sortable').forEach(th => {
    th.addEventListener('click', () => {
        const col = th.dataset.col;
        if (apsSortCol === col) {
            apsSortDir = (apsSortDir + 1) % 3;
        } else {
            apsSortCol = col;
            apsSortDir = 1;
        }

        // Update header classes
        document.querySelectorAll('#qc-table .sortable').forEach(h => {
            h.classList.remove('sort-asc', 'sort-desc');
        });
        if (apsSortDir === 1) th.classList.add('sort-asc');
        else if (apsSortDir === 2) th.classList.add('sort-desc');

        renderApsTable();
    });
});

// APS Column Toggle
const apsColToggleBtn = document.getElementById('aps-col-toggle-btn');
const apsColDropdown = document.getElementById('aps-col-dropdown');

if (apsColToggleBtn && apsColDropdown) {
    apsColToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        apsColDropdown.classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
        if (!apsColDropdown.contains(e.target) && e.target !== apsColToggleBtn) {
            apsColDropdown.classList.add('hidden');
        }
    });

    apsColDropdown.querySelectorAll('input[type="checkbox"]').forEach(cb => {
        cb.addEventListener('change', () => {
            const colIdx = parseInt(cb.dataset.colIdx);
            const table = document.getElementById('qc-table');
            // Toggle header
            const ths = table.querySelectorAll('thead th');
            if (ths[colIdx]) {
                ths[colIdx].classList.toggle('col-hidden', !cb.checked);
            }
            // Toggle body cells
            table.querySelectorAll('tbody tr').forEach(tr => {
                const tds = tr.querySelectorAll('td');
                if (tds[colIdx]) {
                    tds[colIdx].classList.toggle('col-hidden', !cb.checked);
                }
            });
        });
    });
}

// ============ APS TAB ============

let apsSortCol = null;
let apsSortDir = 0; // 0 = none, 1 = asc, 2 = desc
let apsIsAnalyzed = false;

function populateApsTab() {
    const hint = document.getElementById('aps-tab-hint');
    const badge = document.getElementById('aps-count-badge');
    const lineFilter = document.getElementById('aps-line-filter');
    const statsBar = document.getElementById('aps-stats-bar');

    if (!state.apsRecords || state.apsRecords.length === 0) {
        hint.style.display = '';
        return;
    }
    hint.style.display = 'none';
    badge.innerText = state.apsRecords.length.toLocaleString();

    // Populate line filter
    const lines = [...new Set(state.apsRecords.map(p => p.lineName))].sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
    lineFilter.innerHTML = '<option value="all">All Lines</option>';
    lines.forEach(ln => {
        lineFilter.innerHTML += `<option value="${ln}">Line ${ln}</option>`;
    });

    statsBar.classList.add('hidden');
    apsIsAnalyzed = false;

    renderApsTable();
}

function renderApsTable() {
    const tbody = elements.qcTableBody;
    if (!tbody) return;

    const lineFilter = document.getElementById('aps-line-filter').value;
    const searchFilter = (document.getElementById('aps-searchbox')?.value || '').toLowerCase();

    let data = state.apsRecords.filter(p => {
        if (lineFilter !== 'all' && p.lineName !== lineFilter) return false;
        if (searchFilter) {
            const matchTxt = `L${p.lineName} P${p.pointNumber} V${p.vibNum}`.toLowerCase();
            if (!matchTxt.includes(searchFilter)) return false;
        }
        return true;
    });

    if (apsSortCol && apsSortDir !== 0) {
        data.sort((a, b) => {
            let va = a[apsSortCol];
            let vb = b[apsSortCol];
            if (typeof va === 'string' && !isNaN(va)) va = parseFloat(va);
            if (typeof vb === 'string' && !isNaN(vb)) vb = parseFloat(vb);

            if (va < vb) return apsSortDir === 1 ? -1 : 1;
            if (va > vb) return apsSortDir === 1 ? 1 : -1;
            return 0;
        });
    }

    const criteria = getQCCriteria();

    tbody.innerHTML = '';
    data.forEach((r, index) => {
        const tr = document.createElement('tr');

        let phaseClass = '';
        let distClass = '';
        let forceClass = '';
        let driveClass = '';

        if (apsIsAnalyzed) {
            // Use per-record analysis flags
            if (r._badPhase) phaseClass = 'vaps-cell-bad';
            if (r._badDist) distClass = 'vaps-cell-bad';
            else if (r.peakDist > (criteria.maxPeakDist * 0.7)) distClass = 'cell-warn';

            if (r.avgForce < criteria.driveMin) forceClass = 'vaps-cell-bad';
            else if (r.avgForce < 75) forceClass = 'cell-warn';

            if (r.drive < criteria.driveMin) driveClass = 'vaps-cell-bad';
            else if (r.drive < criteria.driveMax * 0.8) driveClass = 'cell-warn';
        }

        tr.innerHTML = `
            <td>${r.lineName}</td>
            <td>${r.pointNumber}</td>
            <td>${r.vibNum}</td>
            <td class="${driveClass}">${r.drive}</td>
            <td class="${phaseClass}">${r.avgPhase}</td>
            <td>${r.peakPhase}</td>
            <td class="${distClass}">${r.avgDist}</td>
            <td>${r.peakDist}</td>
            <td class="${forceClass}">${r.avgForce}</td>
            <td>${r.peakForce}</td>
            <td>${r.stiffness}</td>
            <td>${r.viscosity}</td>
        `;

        if (r._rejected) tr.classList.add('aps-row-rejected');

        tr.addEventListener('click', (e) => {
            if (e.shiftKey && state.apsLastSelectedIndex !== -1) {
                const start = Math.min(index, state.apsLastSelectedIndex);
                const end = Math.max(index, state.apsLastSelectedIndex);
                state.apsSelectedRows.clear();
                for (let i = start; i <= end; i++) {
                    state.apsSelectedRows.add(i);
                }
            } else if (e.ctrlKey || e.metaKey) {
                if (state.apsSelectedRows.has(index)) {
                    state.apsSelectedRows.delete(index);
                } else {
                    state.apsSelectedRows.add(index);
                    state.apsLastSelectedIndex = index;
                }
            } else {
                state.apsSelectedRows.clear();
                state.apsSelectedRows.add(index);
                state.apsLastSelectedIndex = index;
            }
            updateApsSelectionUI();
        });

        tbody.appendChild(tr);
    });

    updateApsSelectionUI();
}

function updateApsSelectionUI() {
    const tbody = elements.qcTableBody;
    if (!tbody) return;
    const rows = tbody.querySelectorAll('tr');
    rows.forEach((tr, i) => {
        if (state.apsSelectedRows.has(i)) {
            tr.classList.add('aps-row-selected');
        } else {
            tr.classList.remove('aps-row-selected');
        }
    });
}

function analyzeApsTab() {
    apsIsAnalyzed = true;
    const statsBar = document.getElementById('aps-stats-bar');
    const criteria = getQCCriteria();

    // Reset all records
    state.apsRecords.forEach(r => { r._rejected = false; r._badPhase = false; r._badDist = false; });

    // Group records by Line+Point
    const pointGroups = new Map();
    state.apsRecords.forEach(r => {
        const key = `${r.lineName}-${r.pointNumber}`;
        if (!pointGroups.has(key)) {
            pointGroups.set(key, { lineName: r.lineName, pointNumber: r.pointNumber, records: [] });
        }
        pointGroups.get(key).records.push(r);
    });

    let validCount = 0;
    let rejPhaseCount = 0;
    let rejDistCount = 0;

    pointGroups.forEach(group => {
        const recs = group.records;
        let failedPhase = false;
        let failedDist = false;

        // Evaluate all sweeps
        let distFailCount = 0;
        recs.forEach(r => {
            r._badPhase = false;
            r._badDist = false;

            // Phase check: peakPhase > maxPeakPhase
            if (Math.abs(r.peakPhase) > criteria.maxPeakPhase) {
                r._badPhase = true;
            }
            // Distortion check: peakDist > maxPeakDist
            if (r.peakDist > criteria.maxPeakDist) {
                distFailCount++;
                r._badDist = true;
            }
        });

        // Rule: If point has more sweeps than ideal (repeated), it's ACCEPTED
        if (recs.length <= criteria.sweepsPerPoint) {
            // Did any sweep fail phase?
            failedPhase = recs.some(r => r._badPhase);

            // Distortion tolerance: if % of failing sweeps > tolerance, reject
            const distFailPct = recs.length > 0 ? (distFailCount / recs.length) * 100 : 0;
            if (distFailPct > criteria.distTolerancePct) {
                failedDist = true;
            }
        }


        // Mark records
        if (failedPhase || failedDist) {
            recs.forEach(r => { r._rejected = true; });
            if (failedPhase) rejPhaseCount++;
            if (failedDist && !failedPhase) rejDistCount++;
        } else {
            validCount++;
        }
    });

    // ---- Skipped Points Detection ----
    // Group unique point numbers per line and detect the increment pattern
    const linePoints = new Map();
    state.apsRecords.forEach(r => {
        const pn = parseFloat(r.pointNumber) || 0;
        if (!linePoints.has(r.lineName)) linePoints.set(r.lineName, new Set());
        linePoints.get(r.lineName).add(pn);
    });

    let skippedCount = 0;
    const skippedDetails = [];

    linePoints.forEach((ptSet, lineName) => {
        const pts = [...ptSet].sort((a, b) => a - b);
        if (pts.length < 3) return; // Not enough data to detect pattern

        // Find the most common increment between consecutive points
        const diffs = [];
        for (let i = 1; i < pts.length; i++) {
            const d = Math.round((pts[i] - pts[i - 1]) * 100) / 100; // handle floating point
            if (d > 0) diffs.push(d);
        }
        if (diffs.length === 0) return;

        // Most frequent diff = the increment
        const freq = {};
        diffs.forEach(d => { freq[d] = (freq[d] || 0) + 1; });
        let bestInc = diffs[0], bestCount = 0;
        Object.entries(freq).forEach(([k, c]) => {
            if (c > bestCount) { bestInc = parseFloat(k); bestCount = c; }
        });

        // Generate expected sequence and find missing
        const minPt = pts[0];
        const maxPt = pts[pts.length - 1];
        for (let expected = minPt; expected <= maxPt; expected = Math.round((expected + bestInc) * 100) / 100) {
            if (!ptSet.has(expected)) {
                skippedCount++;
                skippedDetails.push('L' + lineName + ' P' + expected);
            }
        }
    });

    state.apsSkippedDetails = skippedDetails;

    document.getElementById('as-valid').innerText = validCount;
    document.getElementById('as-rej-phase').innerText = rejPhaseCount;
    document.getElementById('as-rej-dist').innerText = rejDistCount;
    document.getElementById('as-skipped').innerText = skippedCount;

    statsBar.classList.remove('hidden');
    renderApsTable();
    renderApsCharts(validCount, rejPhaseCount, rejDistCount);
}

// ============ APS CHARTS ============

// Store chart instances for cleanup
let apsChartInstances = {};

function renderApsCharts(validCount, rejPhaseCount, rejDistCount) {
    const container = document.getElementById('aps-charts-container');
    if (!container || typeof Chart === 'undefined') return;
    container.classList.remove('hidden');

    // Shared Chart.js defaults based on current theme
    const isLight = document.body.classList.contains('light-mode');
    const chartTheme = {
        color: isLight ? '#475569' : '#94a3b8',
        borderColor: isLight ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.06)',
        font: { family: 'Outfit, sans-serif', size: 11 }
    };

    // Destroy previous chart instances
    Object.values(apsChartInstances).forEach(c => { if (c) c.destroy(); });
    apsChartInstances = {};

    const criteria = getQCCriteria();

    // ---- 1. Per-Vibrator Performance (Grouped Bar) ----
    const vibGroups = {};
    state.apsRecords.forEach(r => {
        const vKey = `V${r.vibNum}`;
        if (!vibGroups[vKey]) vibGroups[vKey] = { phases: [], dists: [], forces: [], drives: [] };
        vibGroups[vKey].phases.push(Math.abs(r.peakPhase));
        vibGroups[vKey].dists.push(r.peakDist);
        vibGroups[vKey].forces.push(r.avgForce);
        vibGroups[vKey].drives.push(r.drive);
    });
    const vibLabels = Object.keys(vibGroups).sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)));
    const avg = arr => arr.length > 0 ? (arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(1) : 0;

    apsChartInstances.vibrator = new Chart(document.getElementById('aps-chart-vibrator'), {
        type: 'bar',
        data: {
            labels: vibLabels,
            datasets: [
                {
                    label: 'Avg Peak Phase°',
                    data: vibLabels.map(v => avg(vibGroups[v].phases)),
                    backgroundColor: 'rgba(139, 92, 246, 0.7)',
                    borderColor: 'rgba(139, 92, 246, 1)',
                    borderWidth: 1
                },
                {
                    label: 'Avg Peak Dist%',
                    data: vibLabels.map(v => avg(vibGroups[v].dists)),
                    backgroundColor: 'rgba(245, 158, 11, 0.7)',
                    borderColor: 'rgba(245, 158, 11, 1)',
                    borderWidth: 1
                },
                {
                    label: 'Avg Force%',
                    data: vibLabels.map(v => avg(vibGroups[v].forces)),
                    backgroundColor: 'rgba(16, 185, 129, 0.7)',
                    borderColor: 'rgba(16, 185, 129, 1)',
                    borderWidth: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: chartTheme } },
            scales: {
                x: { ticks: chartTheme, grid: { color: chartTheme.borderColor } },
                y: { ticks: chartTheme, grid: { color: chartTheme.borderColor }, beginAtZero: true }
            }
        }
    });

    // ---- 2. Threshold Violations per Vibrator (Stacked Bar) ----
    const vibViolations = {};
    vibLabels.forEach(v => { vibViolations[v] = { phase: 0, dist: 0 }; });
    state.apsRecords.forEach(r => {
        const vKey = `V${r.vibNum}`;
        if (!vibViolations[vKey]) vibViolations[vKey] = { phase: 0, dist: 0 };
        if (Math.abs(r.peakPhase) > criteria.maxPeakPhase) vibViolations[vKey].phase++;
        if (r.peakDist > criteria.maxPeakDist) vibViolations[vKey].dist++;
    });

    apsChartInstances.status = new Chart(document.getElementById('aps-chart-status'), {
        type: 'bar',
        data: {
            labels: vibLabels,
            datasets: [
                {
                    label: `Phase > ${criteria.maxPeakPhase}°`,
                    data: vibLabels.map(v => vibViolations[v].phase),
                    backgroundColor: 'rgba(239, 68, 68, 0.7)',
                    borderColor: 'rgba(239, 68, 68, 1)',
                    borderWidth: 1
                },
                {
                    label: `Dist > ${criteria.maxPeakDist}%`,
                    data: vibLabels.map(v => vibViolations[v].dist),
                    backgroundColor: 'rgba(245, 158, 11, 0.7)',
                    borderColor: 'rgba(245, 158, 11, 1)',
                    borderWidth: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: chartTheme } },
            scales: {
                x: { stacked: true, ticks: chartTheme, grid: { color: chartTheme.borderColor }, title: { display: true, text: 'Vibrator', color: chartTheme.color } },
                y: { stacked: true, ticks: chartTheme, grid: { color: chartTheme.borderColor }, beginAtZero: true, title: { display: true, text: 'Violations', color: chartTheme.color } }
            }
        }
    });

    // ---- 3. Phase per Vibrator (Bar) ----
    apsChartInstances.phase = new Chart(document.getElementById('aps-chart-phase'), {
        type: 'bar',
        data: {
            labels: vibLabels,
            datasets: [
                {
                    label: 'Avg Phase°',
                    data: vibLabels.map(v => avg(vibGroups[v].phases.map(p => p))),
                    backgroundColor: vibLabels.map(v => {
                        const a = vibGroups[v].phases.reduce((s, x) => s + x, 0) / vibGroups[v].phases.length;
                        return a > criteria.maxPeakPhase ? 'rgba(239, 68, 68, 0.7)' : 'rgba(139, 92, 246, 0.6)';
                    }),
                    borderColor: vibLabels.map(v => {
                        const a = vibGroups[v].phases.reduce((s, x) => s + x, 0) / vibGroups[v].phases.length;
                        return a > criteria.maxPeakPhase ? 'rgba(239, 68, 68, 1)' : 'rgba(139, 92, 246, 1)';
                    }),
                    borderWidth: 1
                },
                {
                    label: 'Max Phase°',
                    data: vibLabels.map(v => Math.max(...vibGroups[v].phases)),
                    backgroundColor: vibLabels.map(v => {
                        const mx = Math.max(...vibGroups[v].phases);
                        return mx > criteria.maxPeakPhase ? 'rgba(239, 68, 68, 0.4)' : 'rgba(139, 92, 246, 0.3)';
                    }),
                    borderColor: vibLabels.map(v => {
                        const mx = Math.max(...vibGroups[v].phases);
                        return mx > criteria.maxPeakPhase ? 'rgba(239, 68, 68, 1)' : 'rgba(139, 92, 246, 1)';
                    }),
                    borderWidth: 1,
                    borderDash: [3, 3]
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: chartTheme } },
            scales: {
                x: { ticks: chartTheme, grid: { color: chartTheme.borderColor }, title: { display: true, text: 'Vibrator', color: chartTheme.color } },
                y: { ticks: chartTheme, grid: { color: chartTheme.borderColor }, beginAtZero: true, title: { display: true, text: 'Phase°', color: chartTheme.color } }
            }
        }
    });

    // ---- 4. Distortion per Vibrator (Bar) ----
    apsChartInstances.dist = new Chart(document.getElementById('aps-chart-dist'), {
        type: 'bar',
        data: {
            labels: vibLabels,
            datasets: [
                {
                    label: 'Avg Dist%',
                    data: vibLabels.map(v => avg(vibGroups[v].dists)),
                    backgroundColor: vibLabels.map(v => {
                        const a = vibGroups[v].dists.reduce((s, x) => s + x, 0) / vibGroups[v].dists.length;
                        return a > criteria.maxPeakDist ? 'rgba(239, 68, 68, 0.7)' : 'rgba(245, 158, 11, 0.6)';
                    }),
                    borderColor: vibLabels.map(v => {
                        const a = vibGroups[v].dists.reduce((s, x) => s + x, 0) / vibGroups[v].dists.length;
                        return a > criteria.maxPeakDist ? 'rgba(239, 68, 68, 1)' : 'rgba(245, 158, 11, 1)';
                    }),
                    borderWidth: 1
                },
                {
                    label: 'Max Dist%',
                    data: vibLabels.map(v => Math.max(...vibGroups[v].dists)),
                    backgroundColor: vibLabels.map(v => {
                        const mx = Math.max(...vibGroups[v].dists);
                        return mx > criteria.maxPeakDist ? 'rgba(239, 68, 68, 0.4)' : 'rgba(245, 158, 11, 0.3)';
                    }),
                    borderColor: vibLabels.map(v => {
                        const mx = Math.max(...vibGroups[v].dists);
                        return mx > criteria.maxPeakDist ? 'rgba(239, 68, 68, 1)' : 'rgba(245, 158, 11, 1)';
                    }),
                    borderWidth: 1,
                    borderDash: [3, 3]
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: chartTheme } },
            scales: {
                x: { ticks: chartTheme, grid: { color: chartTheme.borderColor }, title: { display: true, text: 'Vibrator', color: chartTheme.color } },
                y: { ticks: chartTheme, grid: { color: chartTheme.borderColor }, beginAtZero: true, title: { display: true, text: 'Distortion%', color: chartTheme.color } }
            }
        }
    });
}

// ---- OBS (Observer Log) Parser ----
function parseOBSFile(fileContent) {
    const lines = fileContent.split('\n');
    const records = [];

    // Skip header lines (first 5 lines typically)
    let dataStarted = false;
    let headerLine = '';

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        // Detect header row (starts with "File #")
        if (line.startsWith('File #')) {
            headerLine = line;
            dataStarted = true;
            continue;
        }

        if (line.startsWith('---')) continue;
        if (line.startsWith('Comments:')) continue;
        if (line.startsWith('Date format:')) continue;

        if (!dataStarted) continue;

        // Data rows are tab-delimited
        const cols = line.split('\t');
        if (cols.length < 10) continue;

        try {
            const fileNum = cols[0].trim();
            const shotNum = cols[1].trim();
            const pointIndex = parseInt(cols[7].trim()) || 1;
            const deviation = cols[8].trim();
            const comment = cols[9].trim();
            const easting = parseFloat(cols[10]) || 0;
            const northing = parseFloat(cols[11]) || 0;
            const elevation = parseFloat(cols[12]) || 0;
            const cogState = cols[13] ? cols[13].trim() : '';
            const recordType = cols[29] ? cols[29].trim() : '';

            let lineStr = cols[4] ? cols[4].trim() : ''; 
            let pointStr = cols[6] ? cols[6].trim() : '';
            
            const lineName = Number.isInteger(parseFloat(lineStr)) ? parseInt(lineStr).toString() : lineStr;
            const pointNumber = Number.isInteger(parseFloat(pointStr)) ? parseInt(pointStr).toString() : pointStr;

            records.push({
                fileNum: cols[0] ? cols[0].trim() : '', 
                shotNum: cols[1] ? cols[1].trim() : '', 
                swath: cols[2] ? cols[2].trim() : '', 
                date: cols[3] ? cols[3].trim() : '', 
                lineName, 
                tapeTime: cols[5] ? cols[5].trim() : '', 
                pointNumber, 
                pointIndex: parseInt(cols[7] ? cols[7].trim() : '1') || 1,
                deviation: cols[8] ? cols[8].trim() : '', 
                comment: cols[9] ? cols[9].trim() : '', 
                easting, northing, elevation,
                cogState,
                sfl: cols[14] ? cols[14].trim() : '', 
                tapeLabel: cols[15] ? cols[15].trim() : '', 
                userTapeLabel: cols[16] ? cols[16].trim() : '', 
                extTapeLabel: cols[17] ? cols[17].trim() : '', 
                sfn: cols[18] ? cols[18].trim() : '', 
                auxTraces: cols[19] ? cols[19].trim() : '', 
                processType: cols[20] ? cols[20].trim() : '', 
                spreadNum: cols[21] ? cols[21].trim() : '', 
                pilotLength: cols[22] ? cols[22].trim() : '', 
                sweepLength: cols[23] ? cols[23].trim() : '', 
                testType: cols[24] ? cols[24].trim() : '', 
                tb: cols[25] ? cols[25].trim() : '', 
                nbLiveSeis: cols[26] ? cols[26].trim() : '', 
                maxLiveSeis: cols[27] ? cols[27].trim() : '', 
                histZeroLen: cols[28] ? cols[28].trim() : '', 
                recordType,
                liveSeis: cols[30] ? cols[30].trim() : '', 
                deadSeis: cols[31] ? cols[31].trim() : '', 
                acqError: cols[32] ? cols[32].trim() : '', 
                itb: cols[33] ? cols[33].trim() : '', 
                jday: cols[34] ? cols[34].trim() : '', 
                correlPilot: cols[35] ? cols[35].trim() : '', 
                blasterStatus: cols[36] ? cols[36].trim() : '', 
                writeRetries: cols[37] ? cols[37].trim() : '', 
                gpsTime: cols[38] ? cols[38].trim() : '', 
                tbWindow: cols[39] ? cols[39].trim() : ''
            });
        } catch (e) { }
    }

    state.obsRecords = records;
    elements.obsCountBadge.innerText = records.length;

    // Compute stats
    let voidCount = 0;
    let repeatCount = 0;
    records.forEach(r => {
        if (r.comment.toLowerCase().includes('void')) voidCount++;
        if (r.pointIndex > 1) repeatCount++;
    });

    state.obsRecords = records;
    elements.obsCountBadge.innerText = records.length;
    
    populateObsTab();
    render();
}

let obsSortCol = null;
let obsSortDir = 0; // 0 = none, 1 = asc, 2 = desc
let obsCurrentFilter = 'all';

function populateObsTab() {
    const lineFilter = document.getElementById('obs-line-filter');
    const statsBar = document.getElementById('obs-stats-bar');

    if (!state.obsRecords || state.obsRecords.length === 0) return;

    // Populate line filter
    const lines = [...new Set(state.obsRecords.map(p => p.lineName))].sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
    lineFilter.innerHTML = '<option value="all">All Lines</option>';
    lines.forEach(ln => {
        lineFilter.innerHTML += `<option value="${ln}">Line ${ln}</option>`;
    });

    renderObsTable();
}

function renderObsTable() {
    const tbody = document.getElementById('obs-table-body');
    if (!tbody) return;
    
    const searchStr = (document.getElementById('obs-searchbox')?.value || '').toLowerCase();
    
    let filtered = state.obsRecords.filter(p => {
        if (obsCurrentFilter !== 'all' && p.lineName !== obsCurrentFilter) return false;
        if (searchStr) {
            const matchTxt = `L${p.lineName} P${p.pointNumber} ${p.comment}`.toLowerCase();
            return matchTxt.includes(searchStr);
        }
        return true;
    });

    // Compute UI stats based on filtered data
    let voidCount = 0;
    let repeatCount = 0;
    filtered.forEach(r => {
        if (r.comment.toLowerCase().includes('void')) voidCount++;
        if (r.pointIndex > 1) repeatCount++;
    });

    document.getElementById('obs-total').innerText = filtered.length;
    document.getElementById('obs-void').innerText = voidCount;
    document.getElementById('obs-repeats').innerText = repeatCount;
    document.getElementById('obs-stats-bar').classList.remove('hidden');

    if (obsSortCol && obsSortDir !== 0) {
        filtered.sort((a, b) => {
            let va = a[obsSortCol];
            let vb = b[obsSortCol];
            
            if (obsSortCol === 'lineName' || obsSortCol === 'pointNumber' || obsSortCol === 'deviation' || obsSortCol === 'fileNum' || obsSortCol === 'shotNum') {
                va = parseFloat(va) || 0;
                vb = parseFloat(vb) || 0;
            }

            if (va < vb) return obsSortDir === 1 ? -1 : 1;
            if (va > vb) return obsSortDir === 1 ? 1 : -1;
            return 0;
        });
    }

    tbody.innerHTML = '';

    const renderLimit = Math.min(filtered.length, 1000); // UI Performance cap
    for (let i = 0; i < renderLimit; i++) {
        const r = filtered[i];
        const tr = document.createElement('tr');

        if (r.comment.toLowerCase().includes('void')) {
            tr.classList.add('void-row');
        } else if (r.pointIndex > 1) {
            tr.classList.add('repeat-row');
        }

        const ln = Number.isInteger(parseFloat(r.lineName)) ? parseInt(r.lineName).toString() : r.lineName;
        const pn = Number.isInteger(parseFloat(r.pointNumber)) ? parseInt(r.pointNumber).toString() : r.pointNumber;

        tr.innerHTML = `
            <td>${r.fileNum}</td>
            <td>${r.shotNum}</td>
            <td>${ln}</td>
            <td>${pn}</td>
            <td>${r.pointIndex}</td>
            <td>${r.deviation}</td>
            <td>${r.comment}</td>
            <td>${r.cogState}</td>
            <td>${r.recordType}</td>
        `;

        tr.addEventListener('click', () => {
             document.querySelectorAll('#obs-table-body tr').forEach(row => row.classList.remove('selected'));
             tr.classList.add('selected');
             
             if (elements.appContainer.classList.contains('map-hidden')) {
                 elements.appContainer.classList.remove('map-hidden');
                 setTimeout(() => resizeCanvas(), 300);
             }
             
             state.camera.x = r.easting;
             state.camera.y = r.northing;
             state.camera.zoom = 5;
             state.searchedPoint = { x: r.easting, y: r.northing };
             render();
        });

        tbody.appendChild(tr);
    }
}

// OBS TAB BINDINGS
document.getElementById('obs-line-filter')?.addEventListener('change', (e) => {
    obsCurrentFilter = e.target.value;
    renderObsTable();
});

document.getElementById('obs-searchbox')?.addEventListener('input', () => {
    renderObsTable();
});

document.querySelectorAll('#obs-table .sortable').forEach(th => {
    th.addEventListener('click', () => {
        const col = th.dataset.col;
        if (obsSortCol === col) {
            obsSortDir = (obsSortDir + 1) % 3;
        } else {
            obsSortCol = col;
            obsSortDir = 1;
        }

        document.querySelectorAll('#obs-table .sortable').forEach(h => {
            h.classList.remove('sort-asc', 'sort-desc');
        });
        
        if (obsSortDir === 1) th.classList.add('sort-asc');
        else if (obsSortDir === 2) th.classList.add('sort-desc');

        renderObsTable();
    });
});

// ============ MASTER DATA GRID (ANALYSIS TAB) ============

const BASE_MASTER_COLS = [
    { id: 'lineName', label: 'Line', group: 'Base Data', defaultVisible: true, fixed: true },
    { id: 'pointNumber', label: 'Point', group: 'Base Data', defaultVisible: true, fixed: true },
    { id: 'pointIndex', label: 'Point Index (Reps)', group: 'Base Data', defaultVisible: true },
    
    // SPS
    { id: 'spsX', label: 'SPS Easting', group: 'SPS Data', defaultVisible: true },
    { id: 'spsY', label: 'SPS Northing', group: 'SPS Data', defaultVisible: true },
    { id: 'spsElev', label: 'SPS Elevation', group: 'SPS Data', defaultVisible: true },
    
    // VAPS Main
    { id: 'vapsAvgX', label: 'VAPS Easting', group: 'VAPS Data', defaultVisible: true },
    { id: 'vapsAvgY', label: 'VAPS Northing', group: 'VAPS Data', defaultVisible: true },
    { id: 'vapsElev', label: 'VAPS Elevation', group: 'VAPS Data', defaultVisible: true },
    { id: 'distOffset', label: 'Dist. Offset (m)', group: 'VAPS Data', defaultVisible: true },
    { id: 'elevDiff', label: 'Elev. Diff (m)', group: 'VAPS Data', defaultVisible: true },
    { id: 'vibCount', label: 'Vib Count', group: 'VAPS Data', defaultVisible: true },
    
    // VAPS Extra
    { id: 'vaps_acqNb', label: 'ACQNB', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_fleetNum', label: 'FLEET#', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_vibNum', label: 'VIB#', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_drive', label: 'DRIVE level', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_avgPhase', label: 'AVGPhase', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_peakPhase', label: 'PKPhase', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_avgDist', label: 'AVGDST', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_peakDist', label: 'PKDST', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_avgForce', label: 'AVGForce', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_peakForce', label: 'PKForce', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_day', label: 'DAY', group: 'VAPS Metrics', defaultVisible: false },
    { id: 'vaps_time', label: 'TIME', group: 'VAPS Metrics', defaultVisible: false },
    
    // COG
    { id: 'cogState', label: 'COG State', group: 'COG Data', defaultVisible: true },
    { id: 'cogDeviation', label: 'Deviation (m)', group: 'COG Data', defaultVisible: true },
    
    // APS QC
    { id: 'maxPhase', label: 'Max Phase°', group: 'APS (QC) Data', defaultVisible: true },
    { id: 'maxDist', label: 'Max Dist%', group: 'APS (QC) Data', defaultVisible: true },
    { id: 'avgForce', label: 'Avg Force%', group: 'APS (QC) Data', defaultVisible: true },
    { id: 'avgDrive', label: 'Avg Drive%', group: 'APS (QC) Data', defaultVisible: true },
    
    // OBS
    { id: 'obsFileNum', label: 'File #', group: 'OBS Data', defaultVisible: false },
    { id: 'obsShotNum', label: 'Shot #', group: 'OBS Data', defaultVisible: false },
    { id: 'obsSwath', label: 'Swath', group: 'OBS Data', defaultVisible: false },
    { id: 'obsDate', label: 'Date', group: 'OBS Data', defaultVisible: false },
    { id: 'obsTapeTime', label: 'Tape Time', group: 'OBS Data', defaultVisible: false },
    { id: 'obsComment', label: 'OBS Comment', group: 'OBS Data', defaultVisible: true },
    { id: 'obsRecordType', label: 'Record Type', group: 'OBS Data', defaultVisible: true },
    { id: 'obsSfl', label: 'SFL', group: 'OBS Data', defaultVisible: false },
    { id: 'obsTapeLabel', label: 'Tape Label', group: 'OBS Data', defaultVisible: false },
    { id: 'obsUserTapeLabel', label: 'User Def Tape', group: 'OBS Data', defaultVisible: false },
    { id: 'obsExtTapeLabel', label: 'Ext Tape Label', group: 'OBS Data', defaultVisible: false },
    { id: 'obsSfn', label: 'SFN', group: 'OBS Data', defaultVisible: false },
    { id: 'obsAuxTraces', label: 'Nb Aux Traces', group: 'OBS Data', defaultVisible: false },
    { id: 'obsProcessType', label: 'Process Type', group: 'OBS Data', defaultVisible: false },
    { id: 'obsSpreadNum', label: 'Spread #', group: 'OBS Data', defaultVisible: false },
    { id: 'obsPilotLength', label: 'Pilot Length', group: 'OBS Data', defaultVisible: false },
    { id: 'obsSweepLength', label: 'Sweep Length', group: 'OBS Data', defaultVisible: false },
    { id: 'obsTestType', label: 'Type Of Test', group: 'OBS Data', defaultVisible: false },
    { id: 'obsTb', label: 'TB', group: 'OBS Data', defaultVisible: false },
    { id: 'obsNbLiveSeis', label: 'Nb Live Seis', group: 'OBS Data', defaultVisible: false },
    { id: 'obsMaxLiveSeis', label: 'Max Max Seis', group: 'OBS Data', defaultVisible: false },
    { id: 'obsHistZeroLen', label: 'Hist Zero Len', group: 'OBS Data', defaultVisible: false },
    { id: 'obsLiveSeis', label: 'Live Seis', group: 'OBS Data', defaultVisible: false },
    { id: 'obsDeadSeis', label: 'Dead Seis', group: 'OBS Data', defaultVisible: false },
    { id: 'obsAcqError', label: 'Acq Error', group: 'OBS Data', defaultVisible: false },
    { id: 'obsItb', label: 'ITB', group: 'OBS Data', defaultVisible: false },
    { id: 'obsJday', label: 'Jday', group: 'OBS Data', defaultVisible: false },
    { id: 'obsCorrelPilot', label: 'Correl Pilot #', group: 'OBS Data', defaultVisible: false },
    { id: 'obsBlasterStatus', label: 'Blaster Shot Stat', group: 'OBS Data', defaultVisible: false },
    { id: 'obsWriteRetries', label: 'Tape Retries', group: 'OBS Data', defaultVisible: false },
    { id: 'obsGpsTime', label: 'Tb GPS Time', group: 'OBS Data', defaultVisible: false },
    { id: 'obsTbWindow', label: 'Tb Window', group: 'OBS Data', defaultVisible: false },
    
    // QC Result
    { id: 'qcStatus', label: 'QC Result', group: 'QC Attributes', defaultVisible: true }
];

let masterGridCols = [];
let analysisSortCol = null;
let analysisSortDir = 0; // 0 = none, 1 = asc, 2 = desc

// Initialize Columns from LocalStorage or Base
function initMasterGridColumns() {
    const saved = localStorage.getItem('analysisCols');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            // Reconstruct array matching the latest schema in case of updates
            masterGridCols = parsed.map(savedCol => {
                const base = BASE_MASTER_COLS.find(b => b.id === savedCol.id);
                return base ? { ...base, visible: savedCol.visible } : null;
            }).filter(Boolean);
            
            // Add any newly added columns from schema that aren't in saved state
            BASE_MASTER_COLS.forEach(b => {
                if (!masterGridCols.find(m => m.id === b.id)) {
                    masterGridCols.push({ ...b, visible: b.defaultVisible });
                }
            });
        } catch(e) {
            masterGridCols = BASE_MASTER_COLS.map(c => ({...c, visible: c.defaultVisible}));
        }
    } else {
        masterGridCols = BASE_MASTER_COLS.map(c => ({...c, visible: c.defaultVisible}));
    }
}
initMasterGridColumns();

function saveMasterGridColumns() {
    const toSave = masterGridCols.map(c => ({ id: c.id, visible: c.visible }));
    localStorage.setItem('analysisCols', JSON.stringify(toSave));
}

// Bind Column Visibility Dropdown
const analysisColBtn = document.getElementById('analysis-col-toggle-btn');
const analysisColDropdown = document.getElementById('analysis-col-dropdown');

function buildColumnDropdown() {
    if (!analysisColDropdown) return;
    analysisColDropdown.innerHTML = '';
    
    // We want the dropdown items to be draggable!
    let currentGroup = '';
    masterGridCols.forEach((col, index) => {
        if (col.group !== currentGroup) {
            currentGroup = col.group;
            const grpDiv = document.createElement('div');
            grpDiv.className = 'col-dropdown-group';
            grpDiv.style.cssText = 'padding: 5px; background: rgba(56, 189, 248, 0.1); color: #38bdf8; font-weight: bold; font-size: 0.8em; text-transform: uppercase; margin-top: 5px; pointer-events: none;';
            grpDiv.innerText = currentGroup;
            analysisColDropdown.appendChild(grpDiv);
        }
        
        const label = document.createElement('label');
        label.className = 'draggable-col-label';
        label.draggable = true;
        label.dataset.index = index;
        
        const isChecked = col.visible ? 'checked' : '';
        const isDisabled = col.fixed ? 'disabled' : '';
        
        // Use an SVG "grab" handle icon
        label.innerHTML = `
            <span style="opacity: 0.4; cursor: grab; margin-right: 5px;">⋮⋮</span>
            <input type="checkbox" data-col="${col.id}" ${isChecked} ${isDisabled}> 
            ${col.label}
        `;
        
        // Toggle Logic
        const cb = label.querySelector('input');
        cb.addEventListener('change', () => {
            col.visible = cb.checked;
            saveMasterGridColumns();
            renderAnalysisTable(true); // Re-render table and headers
        });

        // HTML5 Drag and Drop Handlers
        label.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', index);
            setTimeout(() => label.style.opacity = '0.5', 0);
        });
        
        label.addEventListener('dragend', () => {
            label.style.opacity = '1';
        });

        label.addEventListener('dragover', (e) => {
            e.preventDefault(); // Necessary to allow dropping
            label.style.borderTop = '2px solid var(--primary-color)';
        });
        
        label.addEventListener('dragleave', () => {
            label.style.borderTop = '';
        });

        label.addEventListener('drop', (e) => {
            e.preventDefault();
            label.style.borderTop = '';
            const draggedIndex = parseInt(e.dataTransfer.getData('text/plain'));
            const targetIndex = index;
            
            if (draggedIndex !== targetIndex) {
                // Reorder array
                const draggedItem = masterGridCols.splice(draggedIndex, 1)[0];
                masterGridCols.splice(targetIndex, 0, draggedItem);
                
                saveMasterGridColumns();
                buildColumnDropdown(); // Redraw UI
                renderAnalysisTable(true); // Redraw Table
            }
        });

        analysisColDropdown.appendChild(label);
    });
}

if (analysisColBtn && analysisColDropdown) {
    buildColumnDropdown();
    
    analysisColBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        analysisColDropdown.classList.toggle('hidden');
    });

    document.addEventListener('click', (e) => {
        if (!analysisColDropdown.contains(e.target) && e.target !== analysisColBtn) {
            analysisColDropdown.classList.add('hidden');
        }
    });
}

function processMasterGridData() {
    // Reconstruct the master Map for the grid
    state.masterMap.clear();

    const addLocalToMaster = (p, source) => {
        const key = `${p.lineName}-${p.pointNumber}`;
        if (!state.masterMap.has(key)) {
            state.masterMap.set(key, { 
                lineName: p.lineName, 
                pointNumber: p.pointNumber,
                pointIndex: p.pointIndex || 1,
                _vapsAcqs: new Map(), // acqNb -> vibrators
                _obsRecords: new Map() // pointIndex -> obs attrs
            });
        }
        const m = state.masterMap.get(key);
        
        // Ensure the Master row always reflects the highest repetition encountered
        if (p.pointIndex && p.pointIndex > m.pointIndex) {
            m.pointIndex = p.pointIndex;
        }
        
        // Merge attributes based on source
        if (source === 'sps') {
            m.spsX = p.x; m.spsY = p.y; m.spsElev = p.elevation;
        } else if (source === 'vaps') {
            m.vapsAvgX = p.avgX; m.vapsAvgY = p.avgY; m.vapsElev = p.avgElev;
            m.distOffset = p.distOffset; m.elevDiff = p.elevDiff;
            
            // Group vibrators by acquisitionNb
            p.vibrators.forEach(v => {
                // IMPORTANT: update master pointIndex from vibrators if it's the highest!
                if (v.pointIndex && v.pointIndex > m.pointIndex) {
                    m.pointIndex = v.pointIndex;
                }
                
                const acq = v.acquisitionNb;
                if (!m._vapsAcqs.has(acq)) {
                    m._vapsAcqs.set(acq, new Map());
                }
                const acqMap = m._vapsAcqs.get(acq);
                
                const existing = acqMap.get(v.vibratorNum);
                // Keep the final repetition logic per Vibrator logic inside this Acquisition
                // Using >= ensures chronologically later records win even if pointIndex didn't increment
                if (!existing || v.pointIndex >= existing.pointIndex) {
                    acqMap.set(v.vibratorNum, v);
                }

                // Track how many times this Acq was repeated:
                // Each time the same vib appears again in the same Acq = one more repeat
                if (!m._acqRepCounts) m._acqRepCounts = new Map();
                if (!m._acqVibSeenCount) m._acqVibSeenCount = new Map();
                const vibSeenKey = `${acq}_${v.vibratorNum}`;
                const seenCount = (m._acqVibSeenCount.get(vibSeenKey) || 0) + 1;
                m._acqVibSeenCount.set(vibSeenKey, seenCount);
                // Repetition count for this Acq = max times any single vib appeared in it
                m._acqRepCounts.set(acq, Math.max(m._acqRepCounts.get(acq) || 1, seenCount));
            });
        } else if (source === 'cog') {

            m.cogState = p.cogState; m.cogDeviation = p.deviation;
        } else if (source === 'aps') {
            // Pick the worst metrics or average
            m.maxPhase = Math.max(m.maxPhase || 0, Math.abs(p.peakPhase || 0));
            m.maxDist = Math.max(m.maxDist || 0, p.peakDist || 0);
            m.avgForce = p.avgForce || m.avgForce;
            m.avgDrive = p.drive || m.avgDrive;
        } else if (source === 'obs') {
            m._obsRecords.set(p.pointIndex, p);
        }
    };

    const criteria = getQCCriteria();

    state.spsPoints.forEach(p => addLocalToMaster(p, 'sps'));
    if (state.vapsPoints) state.vapsPoints.forEach(p => addLocalToMaster(p, 'vaps'));
    state.cogPoints.forEach(p => addLocalToMaster(p, 'cog'));
    state.apsRecords.forEach(p => addLocalToMaster(p, 'aps'));
    if (state.obsRecords) state.obsRecords.forEach(p => addLocalToMaster(p, 'obs'));
    
    state.masterGridData = [];
    
    // Process QC status based on unified features and flatten array of Acquisitions
    state.masterMap.forEach(m => {
        let row = { ...m };
        
        // Blank out repetive labels for visual grouping - no longer needed since 1 row per point
        row.lineNameDisplay = '';
        row.pointNumberDisplay = '';
        row.acqRowIndex = 'Combined'; // Display a placeholder or unique string
        
        // 1. Combine VAPS data across ALL acquisitions
        let allVibs = [];
        if (m._vapsAcqs.size > 0) {
            m._vapsAcqs.forEach(vibsMap => {
                allVibs.push(...Array.from(vibsMap.values()));
            });
            // Sort vibs by VibNum to group them logically in strings
            allVibs.sort((a, b) => a.vibratorNum.localeCompare(b.vibratorNum));
            
            row.vibCount = allVibs.length;
            // Build acqNb display: show each Acq number repeated as many times as it was shot
            // e.g. Acq=1 shot 3 times + Acq=2 shot once → "1, 1, 1, 2"
            const acqNbList = [];
            const sortedAcqKeys = Array.from(m._vapsAcqs.keys()).sort((a, b) => a - b);
            sortedAcqKeys.forEach(acqNb => {
                const reps = (m._acqRepCounts && m._acqRepCounts.get(acqNb)) || 1;
                for (let i = 0; i < reps; i++) acqNbList.push(acqNb);
            });
            row.vaps_acqNb = acqNbList.join(', ');


            row.vaps_fleetNum = [...new Set(allVibs.map(v => v.fleetNum))].join(', ');
            row.vaps_vibNum = allVibs.map(v => v.vibratorNum).join(', ');
            row.vaps_drive = allVibs.map(v => v.driveLevel).join(', ');
            row.vaps_avgPhase = allVibs.map(v => v.avgPhase).join(', ');
            row.vaps_peakPhase = allVibs.map(v => v.peakPhase).join(', ');
            row.vaps_avgDist = allVibs.map(v => v.avgDist).join(', ');
            row.vaps_peakDist = allVibs.map(v => v.peakDist).join(', ');
            row.vaps_avgForce = allVibs.map(v => v.avgForce).join(', ');
            row.vaps_peakForce = allVibs.map(v => v.peakForce).join(', ');
            row.vaps_day = [...new Set(allVibs.map(v => v.dayOfYear))].join(', ');
            row.vaps_time = [...new Set(allVibs.map(v => v.timeStr))].join(', ');
        } else {
            row.vibCount = 0;
        }
        
        // 2. Combine OBS data across ALL acquisitions
        let allObs = Array.from(m._obsRecords.values());
        if (allObs.length > 0) {
            // For text fields like comment, join unique values
            row.obsComment = [...new Set(allObs.map(o => o.comment).filter(Boolean))].join(' | ');
            row.obsRecordType = [...new Set(allObs.map(o => o.recordType).filter(Boolean))].join(', ');
            row.obsFileNum = [...new Set(allObs.map(o => o.fileNum).filter(Boolean))].join(', ');
            row.obsShotNum = [...new Set(allObs.map(o => o.shotNum).filter(Boolean))].join(', ');

            // For other fields, just take the latest one (or the first one, since it applies to the point)
            const latestObs = allObs[allObs.length - 1]; // Assume latest by index is best representative
            row.obsSwath = latestObs.swath;
            row.obsDate = latestObs.date;
            row.obsTapeTime = latestObs.tapeTime;
            row.obsEasting = latestObs.easting;
            row.obsNorthing = latestObs.northing;
            row.obsElevation = latestObs.elevation;
            row.obsSfl = latestObs.sfl;
            row.obsTapeLabel = latestObs.tapeLabel;
            row.obsUserTapeLabel = latestObs.userTapeLabel;
            row.obsExtTapeLabel = latestObs.extTapeLabel;
            row.obsSfn = latestObs.sfn;
            row.obsAuxTraces = latestObs.auxTraces;
            row.obsProcessType = latestObs.processType;
            row.obsSpreadNum = latestObs.spreadNum;
            row.obsPilotLength = latestObs.pilotLength;
            row.obsSweepLength = latestObs.sweepLength;
            row.obsTestType = latestObs.testType;
            row.obsTb = latestObs.tb;
            row.obsNbLiveSeis = latestObs.nbLiveSeis;
            row.obsMaxLiveSeis = latestObs.maxLiveSeis;
            row.obsHistZeroLen = latestObs.histZeroLen;
            row.obsLiveSeis = latestObs.liveSeis;
            row.obsDeadSeis = latestObs.deadSeis;
            row.obsAcqError = latestObs.acqError;
            row.obsItb = latestObs.itb;
            row.obsJday = latestObs.jday;
            row.obsCorrelPilot = latestObs.correlPilot;
            row.obsBlasterStatus = latestObs.blasterStatus;
            row.obsWriteRetries = latestObs.writeRetries;
            row.obsGpsTime = latestObs.gpsTime;
            row.obsTbWindow = latestObs.tbWindow;
        }
        
        // --- Compute QC metrics mirroring evaluatePointQC logic ---
        // Priority: Use APS-derived data if available, else fall back to VAPS allVibs.
        // --- QC: filter to final pointIndex only (exclude cancelled/void recordings) ---
        // m.pointIndex holds the highest pointIndex seen for this point.
        // Records with lower pointIndex are void/cancelled and must not affect QC.
        const finalPointIdx = m.pointIndex || 1;
        const evalVibs = allVibs.filter(v => v.pointIndex === finalPointIdx);

        let evalMaxPhase = 0;
        let evalDistPct  = 0;
        let evalAvgDrive;
        let evalHasData = false;

        if (evalVibs.length > 0) {
            evalHasData = true;
            let failedDistSweeps = 0;
            const totalSweeps = evalVibs.length;
            let sumDrive = 0;
            let driveCount = 0;

            evalVibs.forEach(v => {

                // Phase: track worst absolute peak
                const absPk = Math.abs(parseFloat(v.peakPhase) || 0);
                if (absPk > evalMaxPhase) evalMaxPhase = absPk;

                // Distortion: count sweeps exceeding threshold
                const pkDst = parseFloat(v.peakDist) || 0;
                if (pkDst > criteria.maxPeakDist) failedDistSweeps++;

                // Drive: compute average (skip zero / cancelled sweeps)
                const drv = parseFloat(v.driveLevel) || 0;
                if (drv > 0) { sumDrive += drv; driveCount++; }
            });

            evalDistPct  = totalSweeps > 0 ? Math.round((failedDistSweeps / totalSweeps) * 100) : 0;
            evalAvgDrive = driveCount > 0 ? sumDrive / driveCount : undefined;

            // NOTE: We intentionally do NOT override evalMaxPhase/evalAvgDrive with APS data here.
            // APS metrics (m.maxPhase, m.avgDrive) are accumulated without deduplication and would
            // include cancelled/void sweep data. VAPS-derived values above are already properly
            // deduplicated to the final pointIndex, making them more accurate for QC.

        }

        let qcStatus = 'Accepted';
        let failReasons = [];

        if (evalHasData) {
            if (evalMaxPhase > criteria.maxPeakPhase) failReasons.push('Phase');
            if (evalDistPct  > criteria.distTolerancePct) failReasons.push('Dist%');
            if (evalAvgDrive !== undefined &&
                (evalAvgDrive < criteria.driveMin || evalAvgDrive > criteria.driveMax)) failReasons.push('Drive');
        }

        if (failReasons.length > 0) {
            qcStatus = `Rejected (${failReasons.join(', ')})`;
        } else if (!row.vapsAvgX) {
            qcStatus = 'Missing';
        } else if (row.obsComment && row.obsComment.toLowerCase().includes('void')) {
            qcStatus = 'Void';
        }

        
        row.qcStatus = qcStatus;
        state.masterGridData.push(row);
    });

    populateAnalysisTab();
}

function initAnalysisEvents() {
    // Bind main analyze button
    document.getElementById('analyze-btn')?.addEventListener('click', processMasterGridData);
    
    // Bind Export to CSV (Dynamic JSON to CSV since Table is replaced by Cards)
    document.getElementById('export-csv-btn')?.addEventListener('click', () => {
        if (!state.masterGridData || state.masterGridData.length === 0) return;
        
        let visibleCols = masterGridCols.filter(col => col.visible);
        let headerRow = visibleCols.map(col => `"${col.label}"`).join(',');
        
        // Re-apply same filters as UI so export matches what user sees
        let exportData = [...state.masterGridData];
        const searchStr = (document.getElementById('analysis-searchbox')?.value || '').toLowerCase();
        if (searchStr) {
            exportData = exportData.filter(r => {
                return visibleCols.some(col => {
                    const val = r[col.id];
                    return val !== undefined && val !== null && String(val).toLowerCase().includes(searchStr);
                });
            });
        }
        
        const activeFilterBtn = document.querySelector('#analysis-filters .filter-btn.active');
        const filterType = activeFilterBtn ? activeFilterBtn.dataset.filter : 'all';
        if (filterType === 'missing') exportData = exportData.filter(r => !r.vapsAvgX);
        else if (filterType === 'highOffset') exportData = exportData.filter(r => r.distOffset > 2.0);
        else if (filterType === 'void') exportData = exportData.filter(r => r.obsComment && r.obsComment.toLowerCase().includes('void'));
        else if (filterType === 'accepted') exportData = exportData.filter(r => r.qcStatus === 'Accepted');
        else if (filterType === 'rejected') exportData = exportData.filter(r => r.qcStatus && r.qcStatus.includes('Rejected'));

        let csvRows = [headerRow];
        exportData.forEach(r => {
            let rowCsv = visibleCols.map(col => {
                let rawVal = r[col.id];
                if (col.id === 'lineName') rawVal = r.lineNameDisplay || r.lineName;
                if (col.id === 'pointNumber') rawVal = r.pointNumberDisplay || r.pointNumber;
                
                let valStr = (rawVal !== undefined && rawVal !== null) ? String(rawVal) : '';
                valStr = valStr.replace(/"/g, '""'); // Escape double quotes
                return `"${valStr}"`;
            }).join(',');
            csvRows.push(rowCsv);
        });
        
        const csvString = csvRows.join('\n');
        const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', 'Master_Grid_Export.csv');
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });
    
    // Setup Search & Events
    document.getElementById('analysis-searchbox')?.addEventListener('input', () => renderAnalysisTable(false));
    
    const filterBtns = document.querySelectorAll('#analysis-filters .filter-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderAnalysisTable(false);
        });
    });
}

function populateAnalysisTab() {
    renderAnalysisTable(true);
}

function renderAnalysisTable(rebuildHeaders = false) {
    const cardsWrapper = document.getElementById('analysis-cards-wrapper');
    if (!cardsWrapper) return;
    // Table header logic is no longer used, so we can skip rebuilding the table thead.
    
    cardsWrapper.innerHTML = '';
    
    if (state.masterMap.size === 0) return;

    let data = state.masterGridData || [];
    // Number of Rows (Acquisitions)
    document.getElementById('analysis-count-badge').innerText = data.length.toLocaleString();

    // -- Calculate Summary Statistics --
    let totalPointsSet = new Set();
    let acceptedSet = new Set();
    let rejectedSet = new Set();
    let voidCount = 0;
    let skippedCount = 0;
    
    // To efficiently compute Voids (which is max(pointIndex) - 1 per point)
    let pointMaxIndexMap = new Map();

    data.forEach(r => {
        const ptKey = `${r.lineName}-${r.pointNumber}`;
        totalPointsSet.add(ptKey);
        
        // Track the highest Point Index (repetition count) for the Void calculation
        const currentMax = pointMaxIndexMap.get(ptKey) || 1;
        if (r.pointIndex > currentMax) {
            pointMaxIndexMap.set(ptKey, r.pointIndex);
        }
        
        // Accepted / Rejected are based on the final qcStatus
        if (r.qcStatus === 'Accepted') {
            acceptedSet.add(ptKey);
            rejectedSet.delete(ptKey); // if it was rejected in an earlier sweep but accepted later, count as accepted
        } else if (r.qcStatus && r.qcStatus.includes('Rejected')) {
            if (!acceptedSet.has(ptKey)) {
                rejectedSet.add(ptKey);
            }
        }
        
        // Skipped points are those missing VAPS data entirely
        // or explicitly marked as Skipped in SPS (from previous logic)
        if (!r.vapsAvgX && r.pointIndex <= 1 && (!r.obsComment || !r.obsComment.toLowerCase().includes('void'))) {
             // In CPD, a skipped point is one in SPS but never shot (missing VAPS) and not voided.
             // We will count it later.
        }
    });
    
    // Sum Voids
    pointMaxIndexMap.forEach((maxIdx) => {
        if (maxIdx > 1) voidCount += (maxIdx - 1);
    });
    
    // Count Skipped (Points in SPS that have no VAPS and no Void comment)
    state.masterMap.forEach(m => {
        if (m.spsX && !m.vapsAvgX) {
            // Check if explicitly voided in OBS
            let isVoid = false;
            if (m._obsRecords) {
                m._obsRecords.forEach(obs => {
                     if (obs.comment && obs.comment.toLowerCase().includes('void')) isVoid = true;
                });
            }
            if (!isVoid) skippedCount++;
        }
    });

    const elStatRec = document.getElementById('stat-recorded');
    const elStatAcc = document.getElementById('stat-accepted');
    const elStatRej = document.getElementById('stat-rejected');
    const elStatVoid = document.getElementById('stat-void');
    const elStatSkip = document.getElementById('stat-skipped');
    
    if (elStatRec) elStatRec.innerText = totalPointsSet.size.toLocaleString();
    if (elStatAcc) elStatAcc.innerText = acceptedSet.size.toLocaleString();
    if (elStatRej) elStatRej.innerText = rejectedSet.size.toLocaleString();
    if (elStatVoid) elStatVoid.innerText = voidCount.toLocaleString();
    if (elStatSkip) elStatSkip.innerText = skippedCount.toLocaleString();
    // ---------------------------------

    // 1. Filter by Search
    const searchStr = (document.getElementById('analysis-searchbox')?.value || '').toLowerCase();
    if (searchStr) {
        data = data.filter(r => {
            return masterGridCols.some(col => {
                if (!col.visible) return false;
                const val = r[col.id];
                return val !== undefined && val !== null && String(val).toLowerCase().includes(searchStr);
            });
        });
    }
    
    // 2. Button Filters
    const activeFilterBtn = document.querySelector('#analysis-filters .filter-btn.active');
    const filterType = activeFilterBtn ? activeFilterBtn.dataset.filter : 'all';
    
    if (filterType === 'missing') {
        data = data.filter(r => !r.vapsAvgX);
    } else if (filterType === 'highOffset') {
        data = data.filter(r => r.distOffset > 2.0);
    } else if (filterType === 'void') {
        data = data.filter(r => r.obsComment && r.obsComment.toLowerCase().includes('void'));
    } else if (filterType === 'accepted') {
        data = data.filter(r => r.qcStatus === 'Accepted');
    } else if (filterType === 'rejected') {
        data = data.filter(r => r.qcStatus && r.qcStatus.includes('Rejected'));
    }

    // 3. Sort
    if (analysisSortCol && analysisSortDir !== 0) {
        data.sort((a, b) => {
            let va = a[analysisSortCol];
            let vb = b[analysisSortCol];
            
            if (va === undefined || va === null || va === '') va = '';
            if (vb === undefined || vb === null || vb === '') vb = '';

            // Try to sort numerically if it looks like numbers
            const numA = parseFloat(va);
            const numB = parseFloat(vb);
            const isNumericA = !isNaN(numA) && isFinite(numA) && String(va).trim() !== '';
            const isNumericB = !isNaN(numB) && isFinite(numB) && String(vb).trim() !== '';

            if (isNumericA && isNumericB) {
                va = numA;
                vb = numB;
            } else {
                va = String(va).toLowerCase();
                vb = String(vb).toLowerCase();
            }

            if (va < vb) return analysisSortDir === 1 ? -1 : 1;
            if (va > vb) return analysisSortDir === 1 ? 1 : -1;
            return 0;
        });
    }

    // 4. Render Cards (performance capped)
    const renderLimit = Math.min(data.length, 500);
    const fmt = (val, dec = 2) => (val !== undefined && val !== null && val !== '') ? (typeof val === 'number' ? val.toFixed(dec) : val) : '<span style="color:#64748b">—</span>';

    for (let i = 0; i < renderLimit; i++) {
        const r = data[i];
        const card = document.createElement('div');
        card.className = 'smart-card';
        
        // Status Colors & Badges
        let statusClass = 'card-status-missing';
        let statusLabel = 'Missing';
        if (r.qcStatus === 'Accepted') {
            statusClass = 'card-status-accepted';
            statusLabel = 'Accepted';
        } else if (r.qcStatus && r.qcStatus.includes('Rejected')) {
            statusClass = 'card-status-rejected';
            statusLabel = 'Rejected';
        } else if (r.qcStatus === 'Void') {
            statusClass = 'card-status-void';
            statusLabel = 'Void';
        }
        card.classList.add(statusClass);
        
        // Header
        const displayLine = r.lineNameDisplay || r.lineName;
        const displayPoint = r.pointNumberDisplay || r.pointNumber;
        const headerHtml = `
            <div class="smart-card-header">
                <div class="smart-card-title" style="flex:1;">L: ${displayLine} / P: ${displayPoint}</div>
                <div class="smart-card-badge">${statusLabel}</div>
                <div class="expand-icon" style="margin-left: 10px; cursor: pointer;">▼</div>
            </div>
        `;
        
        let bodyHtml = `<div class="smart-card-body">`;
        
        // Dynamically add enabled columns
        masterGridCols.forEach(col => {
            if (!col.visible) return;
            // Skip line and point as they are in the header
            if (col.id === 'lineName' || col.id === 'pointNumber' || col.id === 'qcStatus') return;
            
            let rawVal = r[col.id];
            let displayVal = '';
            
            if (['pointIndex', 'vibCount'].includes(col.id)) {
                displayVal = fmt(rawVal, 0);
            } else if (col.group === 'OBS Data' || col.id.startsWith('vaps_')) {
                displayVal = (rawVal !== undefined && rawVal !== null && rawVal !== '') ? rawVal : '<span style="color:#64748b">—</span>';
            } else {
                displayVal = fmt(rawVal);
            }
            
            // Highlight High Offset
            if (col.id === 'distOffset' && rawVal > 2) {
                displayVal = `<span style="color:#ef4444; font-weight:bold;">${displayVal}</span>`;
            }

            bodyHtml += `
                <div class="card-metric">
                    <span>${col.label}</span>
                    <strong>${displayVal}</strong>
                </div>
            `;
        });
        
        bodyHtml += `</div>`;
        card.innerHTML = headerHtml + bodyHtml;
        
        card.addEventListener('click', () => {
             card.classList.toggle('expanded');
             
             // Prioritize VAPS coords, fallback to SPS
             const tx = r.vapsAvgX || r.spsX;
             const ty = r.vapsAvgY || r.spsY;
             if (tx && ty) {
                 state.camera.x = tx;
                 state.camera.y = ty;
                 state.camera.zoom = 5;
                 state.searchedPoint = { x: tx, y: ty };
                 drawMap();
                 
                 // Show properties panel
                 document.getElementById('properties-panel')?.classList.remove('hidden');
                 if (typeof displayPointProperties === 'function') {
                     displayPointProperties(r.lineName, r.pointNumber);
                 }
             }
        });
        
        cardsWrapper.appendChild(card);
    }
}

// Simple CSV Exporter helper
function exportTableToCSV(tableId, filename) {
    const table = document.getElementById(tableId);
    let csv = [];
    for (let i = 0; i < table.rows.length; i++) {
        let row = [], cols = table.rows[i].querySelectorAll('td, th');
        for (let j = 0; j < cols.length; j++) {
            // Only export visible columns
            if (cols[j].classList.contains('hidden') || cols[j].style.display === 'none') continue;
            let data = cols[j].innerText.replace(/(\r\n|\n|\r)/gm, '').replace(/(\s\s)/gm, ' ');
            data = data.replace(/"/g, '""');
            row.push('"' + data + '"');
        }
        csv.push(row.join(','));
    }
    const csvFile = new Blob([csv.join('\n')], { type: 'text/csv' });
    const downloadLink = document.createElement('a');
    downloadLink.download = filename;
    downloadLink.href = window.URL.createObjectURL(csvFile);
    downloadLink.style.display = 'none';
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
}

// ============ TRANSFORMS ============

function getScreenCoords(worldX, worldY) {
    const rect = elements.canvasWrapper.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    return {
        x: cx + (worldX - state.camera.x) * state.camera.zoom,
        y: cy - (worldY - state.camera.y) * state.camera.zoom
    };
}

function getWorldCoords(screenX, screenY) {
    const rect = elements.canvasWrapper.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    return {
        x: state.camera.x + (screenX - cx) / state.camera.zoom,
        y: state.camera.y - (screenY - cy) / state.camera.zoom
    };
}

function fitToScreen() {
    if (state.bounds.minX === Infinity) return;

    const rect = elements.canvasWrapper.getBoundingClientRect();
    const dataWidth = state.bounds.maxX - state.bounds.minX;
    const dataHeight = state.bounds.maxY - state.bounds.minY;

    if (dataWidth === 0 || dataHeight === 0) return;

    state.camera.x = (state.bounds.minX + state.bounds.maxX) / 2;
    state.camera.y = (state.bounds.minY + state.bounds.maxY) / 2;

    const zoomX = rect.width / dataWidth * 0.85;
    const zoomY = rect.height / dataHeight * 0.85;
    state.camera.zoom = Math.min(zoomX, zoomY);

    if (elements.placeholder) elements.placeholder.style.opacity = '0';
    render();
}

// ============ DRAW LOGIC ============

function render() {
    const rect = elements.canvasWrapper.getBoundingClientRect();

    const style = getComputedStyle(document.body);
    ctx.fillStyle = style.getPropertyValue('--bg-color').trim();
    ctx.fillRect(0, 0, rect.width, rect.height);

    if (state.spsPoints.length === 0 && state.vapsRawPoints.length === 0 && state.rpsPoints.length === 0 && state.cogPoints.length === 0) return;

    const pointRadius = state.camera.zoom > 1 ? Math.min(state.camera.zoom * 0.5, 4) : 1;
    const showDetails = state.camera.zoom > 2;

    // ---- Draw Line Labels (SPS) ----
    if (state.camera.zoom > 0.1 && state.linesMap) {
        ctx.fillStyle = document.body.classList.contains('light-mode') ? 'rgba(0, 0, 0, 0.4)' : 'rgba(255, 255, 255, 0.4)';
        ctx.font = `${Math.max(10, Math.min(14, 10 * state.camera.zoom))}px Outfit, sans - serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        state.linesMap.forEach((pts, lineName) => {
            if (pts.length === 0) return;
            pts.sort((a, b) => parseFloat(a.pointNumber) - parseFloat(b.pointNumber));
            const endPoint = pts[pts.length - 1];
            const screen = getScreenCoords(endPoint.x, endPoint.y);

            if (screen.x > -50 && screen.x < rect.width + 50 && screen.y > -50 && screen.y < rect.height + 50) {
                ctx.fillText(lineName, screen.x + pointRadius * 3 + 10, screen.y);
            }
        });
    }

    // ---- Draw RPS Points (blue + crosses) ----
    if (state.rpsPoints.length > 0) {
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = Math.max(1, pointRadius * 0.6);

        const crossSize = Math.max(2, pointRadius * 1.2);

        ctx.beginPath();
        for (let i = 0; i < state.rpsPoints.length; i++) {
            const p = state.rpsPoints[i];
            const s = getScreenCoords(p.x, p.y);
            if (s.x < -20 || s.x > rect.width + 20 || s.y < -20 || s.y > rect.height + 20) continue;

            // Draw + cross
            ctx.moveTo(s.x - crossSize, s.y);
            ctx.lineTo(s.x + crossSize, s.y);
            ctx.moveTo(s.x, s.y - crossSize);
            ctx.lineTo(s.x, s.y + crossSize);
        }
        ctx.stroke();

        // RPS line labels
        if (state.camera.zoom > 0.1 && state.rpsLinesMap) {
            ctx.fillStyle = 'rgba(59, 130, 246, 0.5)';
            ctx.font = `${Math.max(10, Math.min(14, 10 * state.camera.zoom))}px Outfit, sans - serif`;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';

            state.rpsLinesMap.forEach((pts, lineName) => {
                if (pts.length === 0) return;
                pts.sort((a, b) => parseFloat(a.pointNumber) - parseFloat(b.pointNumber));
                const startPoint = pts[0];
                const screen = getScreenCoords(startPoint.x, startPoint.y);

                if (screen.x > -50 && screen.x < rect.width + 50 && screen.y > -50 && screen.y < rect.height + 50) {
                    ctx.fillText('R' + lineName, screen.x - pointRadius * 3 - 10, screen.y);
                }
            });
        }
    }

    // ---- Draw SPS Points ----
    if (state.spsPoints.length > 0) {
        ctx.fillStyle = 'rgba(100, 116, 139, 0.8)';

        ctx.beginPath();
        for (let i = 0; i < state.spsPoints.length; i++) {
            const p = state.spsPoints[i];
            const screen = getScreenCoords(p.x, p.y);
            if (screen.x < -20 || screen.x > rect.width + 20 || screen.y < -20 || screen.y > rect.height + 20) continue;

            ctx.moveTo(screen.x + pointRadius, screen.y);
            ctx.arc(screen.x, screen.y, pointRadius, 0, Math.PI * 2);
        }
        ctx.fill();

        // Draw COG circles if zoomed in
        if (showDetails) {
            ctx.strokeStyle = 'rgba(100, 116, 139, 0.3)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            const userDiameter = parseFloat(elements.cogInput.value) || 50;
            const cogRadius = (userDiameter / 2) * state.camera.zoom;
            for (let i = 0; i < state.spsPoints.length; i++) {
                const p = state.spsPoints[i];
                const screen = getScreenCoords(p.x, p.y);
                if (screen.x < -20 || screen.x > rect.width + 20 || screen.y < -20 || screen.y > rect.height + 20) continue;

                ctx.moveTo(screen.x + cogRadius, screen.y);
                ctx.arc(screen.x, screen.y, cogRadius, 0, Math.PI * 2);
            }
            ctx.stroke();
        }
    }

    // ---- Draw VAPS Recorded Points ----
    if (state.vapsRawPoints.length > 0) {
        ctx.fillStyle = '#10b981';

        ctx.beginPath();
        for (let i = 0; i < state.vapsRawPoints.length; i++) {
            const p = state.vapsRawPoints[i];
            const screen = getScreenCoords(p.x, p.y);
            if (screen.x < -20 || screen.x > rect.width + 20 || screen.y < -20 || screen.y > rect.height + 20) continue;

            if (vibratorImgLoaded) {
                const imgSize = Math.max(16, pointRadius * 6);
                ctx.drawImage(vibratorImg, screen.x - imgSize / 2, screen.y - imgSize / 2, imgSize, imgSize);
            } else {
                const vapsRadius = pointRadius * 1.5;
                ctx.moveTo(screen.x + vapsRadius, screen.y);
                ctx.arc(screen.x, screen.y, vapsRadius, 0, Math.PI * 2);
            }
        }
        if (!vibratorImgLoaded) ctx.fill();

        if (showDetails && !vibratorImgLoaded) {
            ctx.shadowColor = '#10b981';
            ctx.shadowBlur = 8;
            ctx.fill();
            ctx.shadowBlur = 0;
        }

        if (showDetails) {
            ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            const vapsCogRadius = pointRadius * 5;
            for (let i = 0; i < state.vapsRawPoints.length; i++) {
                const p = state.vapsRawPoints[i];
                const screen = getScreenCoords(p.x, p.y);
                if (screen.x < -20 || screen.x > rect.width + 20 || screen.y < -20 || screen.y > rect.height + 20) continue;

                ctx.moveTo(screen.x + vapsCogRadius, screen.y);
                ctx.arc(screen.x, screen.y, vapsCogRadius, 0, Math.PI * 2);
            }
            ctx.stroke();

            ctx.fillStyle = '#10b981';
            ctx.font = `bold ${Math.max(10, Math.min(13, 8 * state.camera.zoom))}px Outfit, sans - serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';

            const pointGroups = {};
            for (let i = 0; i < state.vapsRawPoints.length; i++) {
                const p = state.vapsRawPoints[i];
                const key = `${p.x.toFixed(1)},${p.y.toFixed(1)} `;
                if (!pointGroups[key]) pointGroups[key] = [];
                if (!pointGroups[key].some(vp => vp.vibratorNum === p.vibratorNum)) {
                    pointGroups[key].push(p);
                }
            }

            for (const key in pointGroups) {
                const group = pointGroups[key];
                group.sort((a, b) => parseInt(a.vibratorNum) - parseInt(b.vibratorNum));

                for (let j = 0; j < group.length; j++) {
                    const p = group[j];
                    const screen = getScreenCoords(p.x, p.y);
                    if (screen.x < -20 || screen.x > rect.width + 20 || screen.y < -20 || screen.y > rect.height + 20) continue;

                    if (state.camera.zoom > 1.5) {
                        const offsetDirection = (j % 2 === 0) ? -1 : 1;
                        const spreadX = (Math.ceil(j / 2) * offsetDirection * 15);
                        ctx.fillText(p.vibratorNum, screen.x + spreadX, screen.y - vapsCogRadius - 2 - (j > 0 ? 3 : 0));
                    }
                }
            }
        }
    }

    // ---- Draw COG Points (cyan diamonds) ----
    if (state.cogPoints.length > 0 && state.camera.zoom > 0.5) {
        const diamondSize = Math.max(3, pointRadius * 1.8);

        ctx.fillStyle = 'rgba(6, 182, 212, 0.7)';
        ctx.beginPath();
        for (let i = 0; i < state.cogPoints.length; i++) {
            const p = state.cogPoints[i];
            const s = getScreenCoords(p.x, p.y);
            if (s.x < -20 || s.x > rect.width + 20 || s.y < -20 || s.y > rect.height + 20) continue;

            // Diamond shape
            ctx.moveTo(s.x, s.y - diamondSize);
            ctx.lineTo(s.x + diamondSize, s.y);
            ctx.lineTo(s.x, s.y + diamondSize);
            ctx.lineTo(s.x - diamondSize, s.y);
            ctx.closePath();
        }
        ctx.fill();
    }

    // ---- Draw VAPS Average Centers (Resultants Flags) ----
    if (state.camera.zoom > 1.5 && state.vapsPoints && state.vapsPoints.length > 0) {
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;

        ctx.beginPath();
        for (let i = 0; i < state.vapsPoints.length; i++) {
            const group = state.vapsPoints[i];
            if (isNaN(group.avgX) || isNaN(group.avgY)) continue;

            const screen = getScreenCoords(group.avgX, group.avgY);
            if (screen.x < -20 || screen.x > rect.width + 20 || screen.y < -20 || screen.y > rect.height + 20) continue;

            ctx.moveTo(screen.x, screen.y);
            ctx.lineTo(screen.x, screen.y - 16);
            ctx.lineTo(screen.x + 10, screen.y - 11);
            ctx.lineTo(screen.x, screen.y - 6);
        }
        ctx.fill();
        ctx.stroke();
    }

    // ---- Highlight searched point ----
    if (state.searchedPoint) {
        const screen = getScreenCoords(state.searchedPoint.x, state.searchedPoint.y);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, pointRadius * 6, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(screen.x - pointRadius * 10, screen.y);
        ctx.lineTo(screen.x + pointRadius * 10, screen.y);
        ctx.moveTo(screen.x, screen.y - pointRadius * 10);
        ctx.lineTo(screen.x, screen.y + pointRadius * 10);
        ctx.stroke();
    }

    // ---- Highlight hovered point ----
    if (state.hoveredPoint) {
        const screen = getScreenCoords(state.hoveredPoint.x, state.hoveredPoint.y);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(screen.x, screen.y, pointRadius * 3, 0, Math.PI * 2);
        ctx.stroke();
    }

    // ---- Draw Measurement Line ----
    if (state.currentTool === 'measure' && state.measureStartWorld && state.measureCurrentWorld) {
        const startScreen = getScreenCoords(state.measureStartWorld.x, state.measureStartWorld.y);
        const currentScreen = getScreenCoords(state.measureCurrentWorld.x, state.measureCurrentWorld.y);

        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(startScreen.x, startScreen.y);
        ctx.lineTo(currentScreen.x, currentScreen.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(startScreen.x, startScreen.y, 4, 0, Math.PI * 2);
        ctx.arc(currentScreen.x, currentScreen.y, 4, 0, Math.PI * 2);
        ctx.fill();

        const dx = state.measureCurrentWorld.x - state.measureStartWorld.x;
        const dy = state.measureCurrentWorld.y - state.measureStartWorld.y;
        const distance = Math.hypot(dx, dy);

        const midX = (startScreen.x + currentScreen.x) / 2;
        const midY = (startScreen.y + currentScreen.y) / 2;

        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 14px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const text = `${distance.toFixed(2)} m`;
        const textWidth = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(15, 17, 21, 0.8)';
        ctx.fillRect(midX - textWidth / 2 - 4, midY - 22, textWidth + 8, 20);

        ctx.fillStyle = '#f59e0b';
        ctx.fillText(text, midX, midY - 4);
    }

    // ---- Draw Zoom Box ----
    if (state.currentTool === 'zoomBox' && state.zoomBoxStart && state.zoomBoxCurrent) {
        const start = state.zoomBoxStart;
        const current = state.zoomBoxCurrent;

        ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.5;

        const w = current.x - start.x;
        const h = current.y - start.y;

        ctx.fillRect(start.x, start.y, w, h);
        ctx.strokeRect(start.x, start.y, w, h);
    }
}

// ============ INTERACTION HANDLERS ============

elements.canvasWrapper.addEventListener('wheel', (e) => {
    e.preventDefault();

    const rect = elements.canvasWrapper.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const worldBefore = getWorldCoords(mouseX, mouseY);

    const factor = e.deltaY < 0 ? 1.15 : 0.85;
    state.camera.zoom *= factor;

    const worldAfter = getWorldCoords(mouseX, mouseY);
    state.camera.x -= (worldAfter.x - worldBefore.x);
    state.camera.y -= (worldAfter.y - worldBefore.y);
    render();
});

elements.canvasWrapper.addEventListener('mousedown', (e) => {
    state.isDragging = true;
    state.dragStart = { x: e.clientX, y: e.clientY };

    if (state.currentTool === 'measure') {
        const rect = elements.canvasWrapper.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        state.measureStartWorld = getWorldCoords(mouseX, mouseY);
        state.measureCurrentWorld = { ...state.measureStartWorld };
    } else if (state.currentTool === 'zoomBox') {
        const rect = elements.canvasWrapper.getBoundingClientRect();
        state.zoomBoxStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        state.zoomBoxCurrent = { ...state.zoomBoxStart };
    }
});

window.addEventListener('mouseup', () => {
    if (isResizingSidebar) {
        isResizingSidebar = false;
        elements.resizer.classList.remove('resizing');
        document.body.style.cursor = '';
        return;
    }

    state.isDragging = false;

    if (state.currentTool === 'measure' && state.measureStartWorld && state.measureCurrentWorld) {
        const dx = state.measureCurrentWorld.x - state.measureStartWorld.x;
        const dy = state.measureCurrentWorld.y - state.measureStartWorld.y;
        if (Math.hypot(dx, dy) < 0.1) {
            state.measureStartWorld = null;
            state.measureCurrentWorld = null;
            render();
        }
    } else if (state.currentTool === 'zoomBox' && state.zoomBoxStart && state.zoomBoxCurrent) {
        const w = Math.abs(state.zoomBoxCurrent.x - state.zoomBoxStart.x);
        const h = Math.abs(state.zoomBoxCurrent.y - state.zoomBoxStart.y);

        // Minimum box size to avoid accidental clicks zooming too much
        if (w > 10 && h > 10) {
            const minScreenX = Math.min(state.zoomBoxStart.x, state.zoomBoxCurrent.x);
            const minScreenY = Math.min(state.zoomBoxStart.y, state.zoomBoxCurrent.y);
            const maxScreenX = Math.max(state.zoomBoxStart.x, state.zoomBoxCurrent.x);
            const maxScreenY = Math.max(state.zoomBoxStart.y, state.zoomBoxCurrent.y);

            const minWorld = getWorldCoords(minScreenX, minScreenY);
            const maxWorld = getWorldCoords(maxScreenX, maxScreenY);

            const rect = elements.canvasWrapper.getBoundingClientRect();

            const zoomX = rect.width / (maxWorld.x - minWorld.x);
            const zoomY = rect.height / (minWorld.y - maxWorld.y); // Y is flipped

            // Apply zoom with some padding
            state.camera.zoom = Math.min(zoomX, zoomY) * 0.9;

            // Center camera on the box middle
            state.camera.x = (minWorld.x + maxWorld.x) / 2;
            state.camera.y = (minWorld.y + maxWorld.y) / 2;
        }

        state.zoomBoxStart = null;
        state.zoomBoxCurrent = null;
        render();
    }
});

window.addEventListener('mousemove', (e) => {
    if (isResizingSidebar) {
        const newWidth = Math.max(250, Math.min(e.clientX, 600));
        document.documentElement.style.setProperty('--sidebar-width', `${newWidth} px`);
        resizeCanvas();
        return;
    }

    const rect = elements.canvasWrapper.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    if (state.isDragging) {
        const dx = e.clientX - state.dragStart.x;
        const dy = e.clientY - state.dragStart.y;

        if (state.currentTool === 'pan') {
            state.camera.x -= dx / state.camera.zoom;
            state.camera.y += dy / state.camera.zoom;
        } else if (state.currentTool === 'measure') {
            state.measureCurrentWorld = getWorldCoords(mouseX, mouseY);
        } else if (state.currentTool === 'zoomBox') {
            state.zoomBoxCurrent = { x: mouseX, y: mouseY };
        }

        state.dragStart = { x: e.clientX, y: e.clientY };
        render();
    }

    // Hover detection — always runs
    updateHoverDetection(mouseX, mouseY, rect);
});

function updateHoverDetection(mouseX, mouseY, rect) {
    const worldPos = getWorldCoords(mouseX, mouseY);

    let nearest = null;
    let minDist = Infinity;
    const searchThreshold = 20 / state.camera.zoom;

    if (state.vapsRawPoints.length > 0) {
        for (const p of state.vapsRawPoints) {
            const dist = Math.hypot(p.x - worldPos.x, p.y - worldPos.y);
            if (dist < searchThreshold && dist < minDist) {
                minDist = dist;
                nearest = { ...p, type: 'VAPS' };
            }
        }
    }

    if (state.spsPoints.length > 0) {
        for (const p of state.spsPoints) {
            const dist = Math.hypot(p.x - worldPos.x, p.y - worldPos.y);
            if (dist < searchThreshold && dist <= minDist) {
                minDist = dist;
                nearest = { ...p, type: 'SPS' };
            }
        }
    }

    if (state.rpsPoints.length > 0) {
        for (const p of state.rpsPoints) {
            const dist = Math.hypot(p.x - worldPos.x, p.y - worldPos.y);
            if (dist < searchThreshold && dist < minDist) {
                minDist = dist;
                nearest = { ...p, type: 'RPS' };
            }
        }
    }

    if (state.cogPoints.length > 0) {
        for (const p of state.cogPoints) {
            const dist = Math.hypot(p.x - worldPos.x, p.y - worldPos.y);
            if (dist < searchThreshold && dist < minDist) {
                minDist = dist;
                nearest = { ...p, type: 'COG' };
            }
        }
    }

    if (nearest !== state.hoveredPoint) {
        state.hoveredPoint = nearest;

        if (nearest) {
            if (state.tooltipEnabled) elements.tooltip.classList.remove('hidden');
            let diffsHtml = [];

            if (nearest.type === 'VAPS' && nearest.groupData) {
                const gd = nearest.groupData;
                if (!isNaN(gd.distOffset)) {
                    const diffColor = gd.distOffset > 5 ? '#ef4444' : '#10b981';
                    diffsHtml.push(`<div style="font-size:0.8rem; margin-top:2px; color: ${diffColor}"><strong>Avg Offset:</strong> ${gd.distOffset.toFixed(2)}m</div>`);
                }
                if (!isNaN(gd.elevDiff)) {
                    const diffColor = Math.abs(gd.elevDiff) > 5 ? '#ef4444' : '#f59e0b';
                    diffsHtml.push(`<div style="font-size:0.8rem; margin-top:2px; color: ${diffColor}"><strong>Avg Elev. Diff:</strong> ${(gd.elevDiff > 0 ? '+' : '')}${gd.elevDiff.toFixed(2)}m</div>`);
                }

                if (state.cogPoints.length > 0) {
                    const cogMatch = state.cogPoints.find(c => c.lineName === nearest.lineName && c.pointNumber === nearest.pointNumber);
                    if (cogMatch) {
                        let repeatsStr = (cogMatch.pointIndex && cogMatch.pointIndex > 1) ? ` | <span style="color:#f59e0b">Repeats: ${cogMatch.pointIndex}</span>` : '';
                        diffsHtml.push(`<div style="font-size:0.75rem; margin-top:4px; color: #06b6d4; border-top:1px solid var(--border-color); padding-top:4px"><strong>COG:</strong> ${cogMatch.cogState} | <strong>Dev:</strong> ${cogMatch.deviation.toFixed(1)}m${repeatsStr}</div>`);
                    }
                }

                if (state.apsRecords.length > 0) {
                    const apsMatches = state.apsRecords.filter(a => a.lineName === nearest.lineName && a.pointNumber === nearest.pointNumber);
                    if (apsMatches.length > 0) {
                        const avgPhase = (apsMatches.reduce((s, a) => s + a.avgPhase, 0) / apsMatches.length).toFixed(0);
                        const avgDist = (apsMatches.reduce((s, a) => s + a.avgDist, 0) / apsMatches.length).toFixed(0);
                        const avgForce = (apsMatches.reduce((s, a) => s + a.avgForce, 0) / apsMatches.length).toFixed(0);
                        diffsHtml.push(`<div style="font-size:0.75rem; margin-top:2px; color: #a78bfa"><strong>QC:</strong> Ph:${avgPhase}° Dst:${avgDist}% Frc:${avgForce}%</div>`);
                    }
                }
            }

            if (nearest.type === 'COG') {
                diffsHtml.push(`<div style="font-size:0.8rem; margin-top:2px; color: #06b6d4"><strong>COG State:</strong> ${nearest.cogState}</div>`);
                if (nearest.pointIndex && nearest.pointIndex > 1) {
                    diffsHtml.push(`<div style="font-size:0.8rem; margin-top:2px; color: #f59e0b"><strong>Repeats:</strong> ${nearest.pointIndex}</div>`);
                }
                if (!isNaN(nearest.deviation)) {
                    const devColor = nearest.deviation > 5 ? '#ef4444' : '#10b981';
                    diffsHtml.push(`<div style="font-size:0.8rem; margin-top:2px; color: ${devColor}"><strong>Deviation:</strong> ${nearest.deviation.toFixed(1)}m</div>`);
                }
                if (!isNaN(nearest.elevation)) {
                    diffsHtml.push(`<div style="font-size:0.8rem; margin-top:2px"><strong>Elevation:</strong> ${nearest.elevation.toFixed(1)}m</div>`);
                }
            }

            if (nearest.type === 'RPS') {
                diffsHtml.push(`<div style="font-size:0.8rem; margin-top:2px; color: #3b82f6"><strong>Type:</strong> Receiver Point</div>`);
                if (!isNaN(nearest.elevation)) {
                    diffsHtml.push(`<div style="font-size:0.8rem; margin-top:2px"><strong>Elevation:</strong> ${nearest.elevation.toFixed(1)}m</div>`);
                }
            }

            const typeLabel = nearest.type === 'RPS' ? '🔵 RPS' : (nearest.type === 'COG' ? '🔷 COG' : (nearest.type === 'VAPS' ? '🟢 VAPS' : '⚪ SPS'));

            elements.tooltip.innerHTML = `
            <div style="padding-bottom: 4px; border-bottom: 1px solid var(--border-color); margin-bottom: 4px;">
                <strong>Line:</strong> ${nearest.lineName}
        <strong style="margin-left:8px">Point:</strong> ${nearest.pointNumber}
        <span style="margin-left:8px; font-size:0.7rem; opacity:0.7">${typeLabel}</span>
                </div>
            <div><strong>Easting:</strong> ${nearest.x.toFixed(1)} <strong style="margin-left:8px">Northing:</strong> ${nearest.y.toFixed(1)}</div>
                ${diffsHtml.join('')}
        `;
            if (state.tooltipEnabled) elements.tooltip.classList.add('show');

            if (state.statusBarEnabled) {
                const typeLabel2 = nearest.type === 'RPS' ? '🔵 RPS' : (nearest.type === 'COG' ? '🔷 COG' : (nearest.type === 'VAPS' ? '🟢 VAPS' : '⚪ SPS'));
                let parts = [`<strong>Line:</strong> ${nearest.lineName}`, `<strong>Point:</strong> ${nearest.pointNumber}`, `<span style="opacity:0.6">${typeLabel2}</span>`, `<strong>E:</strong> ${nearest.x.toFixed(1)}`, `<strong>N:</strong> ${nearest.y.toFixed(1)}`];
                if (nearest.type === 'VAPS' && nearest.groupData) {
                    const gd = nearest.groupData;
                    if (!isNaN(gd.distOffset)) parts.push(`<span style="color:${gd.distOffset > 5 ? '#ef4444' : '#10b981'}"><strong>Offset:</strong> ${gd.distOffset.toFixed(2)}m</span>`);
                    if (!isNaN(gd.elevDiff)) parts.push(`<span style="color:#f59e0b"><strong>ΔElev:</strong> ${(gd.elevDiff > 0 ? '+' : '')}${gd.elevDiff.toFixed(2)}m</span>`);
                }
                if (nearest.type === 'COG') {
                    parts.push(`<span style="color:#06b6d4"><strong>State:</strong> ${nearest.cogState}</span>`);
                    if (!isNaN(nearest.deviation)) parts.push(`<span style="color:${nearest.deviation > 5 ? '#ef4444' : '#10b981'}"><strong>Dev:</strong> ${nearest.deviation.toFixed(1)}m</span>`);
                }
                if (nearest.type === 'RPS' && !isNaN(nearest.elevation)) {
                    parts.push(`<strong>Elev:</strong> ${nearest.elevation.toFixed(1)}m`);
                }
                elements.statusBarContent.innerHTML = parts.join('<span style="opacity:0.2"> | </span>');
            }
        } else {
            elements.tooltip.classList.remove('show');
            elements.tooltip.classList.add('hidden');
            if (state.statusBarEnabled) {
                elements.statusBarContent.innerHTML = '<span class="status-placeholder">Hover over a point to see details</span>';
            }
        }
        if (!state.isDragging) render();
    }

    if (nearest) {
        const margin = 15;
        let left = mouseX + margin;
        let top = mouseY + margin;

        if (left + elements.tooltip.offsetWidth > rect.width) {
            left = mouseX - elements.tooltip.offsetWidth - margin;
        }
        if (top + elements.tooltip.offsetHeight > rect.height) {
            top = mouseY - elements.tooltip.offsetHeight - margin;
        }

        elements.tooltip.style.left = left + 'px';
        elements.tooltip.style.top = top + 'px';
    }
}

// ============ CONTROLS ============

elements.measureBtn.addEventListener('click', () => {
    if (state.currentTool === 'pan' || state.currentTool === 'zoomBox') {
        state.currentTool = 'measure';
        elements.measureBtn.classList.add('active');
        elements.zoomBoxBtn.classList.remove('active');
        elements.canvasWrapper.style.cursor = 'crosshair';
    } else {
        state.currentTool = 'pan';
        elements.measureBtn.classList.remove('active');
        elements.canvasWrapper.style.cursor = 'grab';
        state.measureStartWorld = null;
        state.measureCurrentWorld = null;
    }
    render();
});

elements.zoomBoxBtn.addEventListener('click', () => {
    if (state.currentTool === 'pan' || state.currentTool === 'measure') {
        state.currentTool = 'zoomBox';
        elements.zoomBoxBtn.classList.add('active');
        elements.measureBtn.classList.remove('active');
        elements.canvasWrapper.style.cursor = 'crosshair';
    } else {
        state.currentTool = 'pan';
        elements.zoomBoxBtn.classList.remove('active');
        elements.canvasWrapper.style.cursor = 'grab';
        state.zoomBoxStart = null;
        state.zoomBoxCurrent = null;
    }
    render();
});

// Tooltip toggle
elements.toggleTooltipBtn.addEventListener('click', () => {
    state.tooltipEnabled = !state.tooltipEnabled;
    elements.toggleTooltipBtn.classList.toggle('active', state.tooltipEnabled);
    if (!state.tooltipEnabled) {
        elements.tooltip.classList.remove('show');
        elements.tooltip.classList.add('hidden');
    }
});

// Status bar toggle
elements.toggleStatusbarBtn.addEventListener('click', () => {
    state.statusBarEnabled = !state.statusBarEnabled;
    elements.toggleStatusbarBtn.classList.toggle('active', state.statusBarEnabled);
    if (state.statusBarEnabled) {
        elements.statusBar.classList.remove('hidden');
    } else {
        elements.statusBar.classList.add('hidden');
    }
});

elements.zoomInBtn.addEventListener('click', () => {
    state.camera.zoom *= 1.2;
    render();
});
elements.zoomOutBtn.addEventListener('click', () => {
    state.camera.zoom *= 0.8;
    render();
});
elements.resetViewBtn.addEventListener('click', fitToScreen);

function jumpToPoint() {
    elements.searchError.classList.add('hidden');
    state.searchedPoint = null;

    const queryLine = elements.searchLine.value.trim().toLowerCase();
    const queryPoint = elements.searchPoint.value.trim().toLowerCase();

    if (!queryLine || !queryPoint) return;

    let target = null;

    for (const p of state.spsPoints) {
        if (p.lineName.toLowerCase() === queryLine && p.pointNumber.toLowerCase() === queryPoint) {
            target = p;
            break;
        }
    }

    if (!target) {
        for (const p of state.vapsRawPoints) {
            if (p.lineName.toLowerCase() === queryLine && p.pointNumber.toLowerCase() === queryPoint) {
                target = p;
                break;
            }
        }
    }

    if (!target) {
        for (const p of state.rpsPoints) {
            if (p.lineName.toLowerCase() === queryLine && p.pointNumber.toLowerCase() === queryPoint) {
                target = p;
                break;
            }
        }
    }

    if (target) {
        state.searchedPoint = target;
        state.camera.x = target.x;
        state.camera.y = target.y;
        state.camera.zoom = 15;

        if (elements.placeholder) elements.placeholder.style.opacity = '0';
        render();
    } else {
        elements.searchError.classList.remove('hidden');
        render();
    }
}

elements.searchBtn.addEventListener('click', jumpToPoint);
elements.searchLine.addEventListener('keypress', (e) => { if (e.key === 'Enter') jumpToPoint(); });
elements.searchPoint.addEventListener('keypress', (e) => { if (e.key === 'Enter') jumpToPoint(); });

// ============ FILE DROP HANDLERS ============

function setupDropzone(dropzone, input, fileNameEl, parseCallback) {
    dropzone.addEventListener('click', (e) => {
        if (e.target !== input) {
            input.click();
        }
    });

    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
    });

    dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('dragover');
    });

    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');

        if (e.dataTransfer.files.length) {
            handleFile(e.dataTransfer.files[0], fileNameEl, parseCallback);
        }
    });

    input.addEventListener('change', (e) => {
        if (e.target.files.length) {
            handleFile(e.target.files[0], fileNameEl, parseCallback);
        }
    });
}

function handleFile(file, nameEl, parseCallback) {
    nameEl.innerText = file.name;
    nameEl.style.color = 'var(--text-primary)';

    const reader = new FileReader();
    reader.onload = (e) => {
        parseCallback(e.target.result);
        buildRelationalMap();
        render();
    };
    reader.readAsText(file);
}

setupDropzone(elements.spsDropzone, elements.spsInput, elements.spsFileName, parseSPSFile);
setupDropzone(elements.vapsDropzone, elements.vapsInput, elements.vapsFileName, parseVAPSFile);
setupDropzone(elements.rpsDropzone, elements.rpsInput, elements.rpsFileName, parseRPSFile);
setupDropzone(elements.cogDropzone, elements.cogFileInput, elements.cogFileName, parseCOGFile);
setupDropzone(elements.apsDropzone, elements.apsInput, elements.apsFileName, parseAPSFile);

// ============ BATCH UPLOAD HANDLER ============

elements.batchDropzone.addEventListener('click', (e) => {
    if (e.target !== elements.batchInput) {
        elements.batchInput.click();
    }
});

elements.batchDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    elements.batchDropzone.classList.add('dragover');
});

elements.batchDropzone.addEventListener('dragleave', () => {
    elements.batchDropzone.classList.remove('dragover');
});

elements.batchDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    elements.batchDropzone.classList.remove('dragover');
    if (e.dataTransfer.files.length) {
        handleBatchFiles(e.dataTransfer.files);
    }
});

elements.batchInput.addEventListener('change', (e) => {
    if (e.target.files.length) {
        handleBatchFiles(e.target.files);
    }
});

function handleBatchFiles(fileList) {
    const files = Array.from(fileList);
    const readPromises = files.map(file => {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const content = e.target.result;
                const type = detectFileType(file.name, content);
                resolve({ name: file.name, content, type });
            };
            reader.readAsText(file);
        });
    });

    Promise.all(readPromises).then(filesData => {
        processBatchFiles(filesData);
    });
}

// ============ COG TAB EVENT BINDINGS ============
const cogSearchbox = document.getElementById('cog-searchbox');
if (cogSearchbox) {
    cogSearchbox.addEventListener('input', renderCogTable);
}

const cogLineFilter = document.getElementById('cog-line-filter');
if (cogLineFilter) {
    cogLineFilter.addEventListener('change', (e) => {
        cogCurrentFilter = e.target.value;
        renderCogTable();
    });
}

document.querySelectorAll('#cog-table th.sortable').forEach(th => {
    th.addEventListener('click', () => {
        const col = th.dataset.col;
        if (cogSortCol === col) {
            cogSortAsc = !cogSortAsc;
        } else {
            cogSortCol = col;
            cogSortAsc = true;
        }

        // Update UI styling for Sort Indicator
        document.querySelectorAll('#cog-table th').forEach(el => el.classList.remove('sort-asc', 'sort-desc'));
        th.classList.add(cogSortAsc ? 'sort-asc' : 'sort-desc');

        renderCogTable();
    });
});

elements.cogInput.addEventListener('input', render);

// ============ GENERIC LIST VIEWER MODAL ============
const listOverlay = document.getElementById('list-viewer-overlay');
const listModalTitle = document.getElementById('list-viewer-title');
const listModalCount = document.getElementById('list-viewer-count');
const listModalUl = document.getElementById('list-viewer-ul');

document.getElementById('list-viewer-close-btn').addEventListener('click', () => {
    listOverlay.classList.add('hidden');
});
listOverlay.addEventListener('click', (e) => {
    if (e.target === listOverlay) listOverlay.classList.add('hidden');
});

function openListViewer(title, dataArray) {
    listModalTitle.innerText = title;
    listModalCount.innerText = `Total: ${dataArray.length} `;
    listModalUl.innerHTML = '';
    dataArray.forEach(item => {
        const li = document.createElement('li');
        li.innerText = item;
        listModalUl.appendChild(li);
    });
    listOverlay.classList.remove('hidden');
}

// Bind VAPS "View All" buttons
const btnPhase = document.getElementById('vs-rej-phase-btn');
if (btnPhase) {
    btnPhase.addEventListener('click', () => {
        if (state.vapsRejPhaseDetails) openListViewer('🔴 Rejected Phase Points', state.vapsRejPhaseDetails);
    });
}
const btnDist = document.getElementById('vs-rej-dist-btn');
if (btnDist) {
    btnDist.addEventListener('click', () => {
        if (state.vapsRejDistDetails) openListViewer('🟠 Rejected Distortion Points', state.vapsRejDistDetails);
    });
}

// Initial resizing
resizeCanvas();

// Initialize Analysis Events
initAnalysisEvents();

// ============ GLOBAL KEYBOARD LISTENERS ============
document.addEventListener('keydown', (e) => {
    // Handle VAPS row deletion
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.vapsSelectedRows.size > 0) {
        // Prevent default backspace navigation if not in an input
        if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
            e.preventDefault();

            // Collect rows to remove
            const indicesToRemove = Array.from(state.vapsSelectedRows).sort((a, b) => b - a); // sort descending

            // Remove from raw points array
            indicesToRemove.forEach(index => {
                state.vapsRawPoints.splice(index, 1);
            });

            // Clear selection
            state.vapsSelectedRows.clear();
            state.vapsLastSelectedIndex = -1;

            // Re-analyze and render
            analyzeVapsTab();
            renderVapsTable();
        }
    }

    // Handle APS row deletion
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.apsSelectedRows.size > 0) {
        if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
            e.preventDefault();
            const indicesToRemove = Array.from(state.apsSelectedRows).sort((a, b) => b - a); // sort descending

            indicesToRemove.forEach(index => {
                state.apsRecords.splice(index, 1);
            });

            state.apsSelectedRows.clear();
            state.apsLastSelectedIndex = -1;

            analyzeApsTab();
            renderApsTable();
        }
    }
});
