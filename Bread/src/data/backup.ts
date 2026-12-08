import { canonical, validateWorkspace } from '../domain/workspace.ts';
import type { Workspace } from '../domain/workspace.ts';
import type { Envelope } from './repository.ts';

async function checksum(value: unknown) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(value)));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
/** 导出业务数据和恢复历史，不包含会话、数据库连接或任何密钥。 */
export async function createBackup(envelope: Envelope): Promise<string> {
  const payload = { workspace: envelope.workspace, recovery: { pending: envelope.pending, conflicts: envelope.conflicts, archives: envelope.archives } };
  return JSON.stringify({ format: 'maijian-backup', version: 1, createdAt: new Date().toISOString(), checksum: await checksum(payload), payload }, null, 2);
}
/** 校验完整备份后返回业务内容；旧的同步身份不会导入到当前账户。 */
export async function readBackup(text: string): Promise<Workspace> {
  if (text.length > 20 * 1024 * 1024) throw new Error('备份超过 20 MB');
  const backup = JSON.parse(text);
  if (backup.format !== 'maijian-backup' || backup.version !== 1 || !backup.payload) throw new Error('这不是支持的麦间备份');
  if (await checksum(backup.payload) !== backup.checksum) throw new Error('备份校验失败，文件可能不完整');
  return validateWorkspace(backup.payload.workspace);
}
