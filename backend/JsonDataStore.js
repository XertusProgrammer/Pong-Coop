import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export default class JsonDataStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.queue = Promise.resolve();
  }

  async read() {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('El archivo de datos no contiene un objeto JSON.');
      }
      return data;
    } catch (error) {
      if (error.code === 'ENOENT') return {};
      throw error;
    }
  }

  async write(data) {
    const temporaryFile = `${this.filePath}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      await fs.writeFile(temporaryFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
      await fs.rename(temporaryFile, this.filePath);
    } catch (error) {
      await fs.rm(temporaryFile, { force: true }).catch(() => {});
      throw error;
    }
  }

  serialize(operation) {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => {});
    return result;
  }

  update(mutator) {
    return this.serialize(async () => {
      const data = await this.read();
      const next = mutator(data) || data;
      await this.write(next);
      return next;
    });
  }

  replace(data) {
    return this.serialize(async () => {
      await this.write(data);
      return data;
    });
  }
}
