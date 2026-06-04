const { logsDao } = require('../db/logs-dao');

class LogService {
    constructor(db) {
        this.logs = logsDao(db);
    }

    log({ jobId = null, level = 'info', source = 'system', message, details = null }) {
        return this.logs.addLog({ jobId, level, source, message, details });
    }

    info(source, message, details = null) {
        return this.log({ level: 'info', source, message, details });
    }

    warn(source, message, details = null) {
        return this.log({ level: 'warn', source, message, details });
    }

    error(source, message, details = null) {
        return this.log({ level: 'error', source, message, details });
    }

    jobInfo(jobId, message) { return this.log({ jobId, level: 'info', source: 'api', message }); }
    jobWarn(jobId, message) { return this.log({ jobId, level: 'warn', source: 'queue', message }); }
    jobError(jobId, message) { return this.log({ jobId, level: 'error', source: 'api', message }); }
}

module.exports = { LogService };
