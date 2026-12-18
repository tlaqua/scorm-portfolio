const STORAGE_PREFIX = 'scorm_portfolio_cmi_v1_';

function createDefaultStore(version) {
  if (version === 'SCORM 2004') {
    return {
      'cmi.learner_name': 'Portfolio Reviewer',
      'cmi.learner_id': 'reviewer-01',
      'cmi.completion_status': 'not attempted',
      'cmi.success_status': 'unknown',
      'cmi.score.raw': '',
      'cmi.score.min': '0',
      'cmi.score.max': '100',
      'cmi.score.scaled': '',
      'cmi.location': '',
      'cmi.suspend_data': ''
    };
  }
  return {
    'cmi.core.student_name': 'Portfolio Reviewer',
    'cmi.core.student_id': 'reviewer-01',
    'cmi.core.lesson_status': 'not attempted',
    'cmi.core.score.raw': '',
    'cmi.core.score.min': '0',
    'cmi.core.score.max': '100',
    'cmi.core.lesson_location': '',
    'cmi.suspend_data': ''
  };
}

export class ScormEmulator {
  constructor({ onLog, onUpdate }) {
    this.onLog = onLog || (() => {});
    this.onUpdate = onUpdate || (() => {});
    this.slug = null;
    this.version = 'SCORM 1.2';
    this.cmi = {};
    this.lastError = '0';
    this.initialized = false;
  }

  getSavedSummary(slug) {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + slug);
      if (!raw) return null;
      const data = JSON.parse(raw);
      const status = data['cmi.core.lesson_status'] || data['cmi.completion_status'] || '';
      const score = data['cmi.core.score.raw'] || data['cmi.score.raw'] || '';
      return { status, score };
    } catch {
      return null;
    }
  }

  attach(slug, version = 'SCORM 1.2') {
    this.slug = slug;
    this.version = version;
    this.initialized = false;
    this.lastError = '0';

    const defaults = createDefaultStore(version);
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_PREFIX + slug) || '{}');
      this.cmi = { ...defaults, ...saved };
    } catch {
      this.cmi = defaults;
    }

    const log = (fn, args = '', result = '') => {
      this.onLog({ time: new Date().toLocaleTimeString(), fn, args, result });
    };

    const emitSnapshot = () => {
      const status =
        this.cmi['cmi.core.lesson_status'] ||
        this.cmi['cmi.success_status'] !== 'unknown' && this.cmi['cmi.success_status'] ||
        this.cmi['cmi.completion_status'] ||
        'not attempted';

      const rawScore = this.cmi['cmi.core.score.raw'] || this.cmi['cmi.score.raw'] || '';
      const scaled = this.cmi['cmi.score.scaled'];
      const numericScore = rawScore !== '' ? Number(rawScore) : scaled ? Math.round(Number(scaled) * 100) : null;

      this.onUpdate({
        status,
        score: Number.isFinite(numericScore) ? numericScore : null,
        location: this.cmi['cmi.core.lesson_location'] || this.cmi['cmi.location'] || '--',
        suspendData: this.cmi['cmi.suspend_data'] || ''
      });
    };

    const persist = () => {
      if (!this.slug) return;
      try {
        localStorage.setItem(STORAGE_PREFIX + this.slug, JSON.stringify(this.cmi));
      } catch {}
    };

    // SCORM 1.2 API
    window.API = {
      LMSInitialize: (param = '') => {
        this.initialized = true;
        this.lastError = '0';
        log('LMSInitialize', `"${param}"`, 'true');
        emitSnapshot();
        return 'true';
      },
      LMSFinish: (param = '') => {
        persist();
        this.initialized = false;
        log('LMSFinish', `"${param}"`, 'true');
        emitSnapshot();
        return 'true';
      },
      LMSGetValue: (key) => {
        const val = this.cmi[key] ?? '';
        log('LMSGetValue', key, JSON.stringify(String(val)));
        return String(val);
      },
      LMSSetValue: (key, val) => {
        this.cmi[key] = String(val);
        log('LMSSetValue', `${key} = ${String(val).slice(0, 60)}`, 'true');
        persist();
        emitSnapshot();
        return 'true';
      },
      LMSCommit: (param = '') => {
        persist();
        log('LMSCommit', `"${param}"`, 'true');
        emitSnapshot();
        return 'true';
      },
      LMSGetLastError: () => this.lastError,
      LMSGetErrorString: () => 'No error',
      LMSGetDiagnostic: () => 'No diagnostic'
    };

    // SCORM 2004 API
    window.API_1484_11 = {
      Initialize: (param = '') => {
        this.initialized = true;
        this.lastError = '0';
        log('Initialize', `"${param}"`, 'true');
        emitSnapshot();
        return 'true';
      },
      Terminate: (param = '') => {
        persist();
        this.initialized = false;
        log('Terminate', `"${param}"`, 'true');
        emitSnapshot();
        return 'true';
      },
      GetValue: (key) => {
        const val = this.cmi[key] ?? '';
        log('GetValue', key, JSON.stringify(String(val)));
        return String(val);
      },
      SetValue: (key, val) => {
        this.cmi[key] = String(val);
        log('SetValue', `${key} = ${String(val).slice(0, 60)}`, 'true');
        persist();
        emitSnapshot();
        return 'true';
      },
      Commit: (param = '') => {
        persist();
        log('Commit', `"${param}"`, 'true');
        emitSnapshot();
        return 'true';
      },
      GetLastError: () => this.lastError,
      GetErrorString: () => 'No error',
      GetDiagnostic: () => 'No diagnostic'
    };

    emitSnapshot();
  }

  resetCurrent() {
    if (!this.slug) return;
    localStorage.removeItem(STORAGE_PREFIX + this.slug);
    this.attach(this.slug, this.version);
  }
}
