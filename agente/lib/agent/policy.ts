import type { Profile } from '../types'

const READ = /^(GET|LIST|SEARCH|FETCH|FIND|READ|QUERY|RETRIEVE|DESCRIBE|COUNT|CHECK|DOWNLOAD|EXPORT|VIEW|LOOKUP|BROWSE|SHOW)$/
const WRITE = /^(SEND|REPLY|FORWARD|POST|PUBLISH|PAY|BUY|PURCHASE|ORDER|CHARGE|REFUND|TRANSFER|INVITE|SHARE|DELETE|REMOVE|TRASH|CANCEL|ARCHIVE|MERGE|DEPLOY|CREATE|UPDATE|EDIT|MODIFY|PATCH|PUT|SET|ADD|INSERT|MOVE|RENAME|WRITE|UPLOAD|EXECUTE|RUN|BATCH|CLEAR|REPLACE|SUBMIT|SIGN|BOOK|CALL|SUBSCRIBE|UNSUBSCRIBE|MARK|LABEL|ASSIGN|CLOSE|COMMENT|REACT|TWEET|BLOCK|GRANT|REVOKE|ENABLE|DISABLE|START|STOP)$/
/** Lo que solo te afecta a ti y se deshace fácilmente. */
const MILD = /^(DRAFT|DRAFTS|LABEL|MARK|ARCHIVE)$/
const HEAVY = /^(SEND|REPLY|FORWARD|POST|PUBLISH|PAY|DELETE|REMOVE|TRASH|SHARE|INVITE|EXECUTE|RUN)$/

/**
 * ¿Hace falta tu permiso para usar esta herramienta de una app?
 * Lo decide el servidor, no el modelo. Ante la duda, pregunta.
 */
export function needsApproval(tool: string, mode: Profile['approvals']): boolean {
  const words = tool.toUpperCase().split('_').slice(1)
  const writes = words.some((w) => WRITE.test(w))
  if (!writes && words.some((w) => READ.test(w))) return false
  if (mode === 'importante' && words.some((w) => MILD.test(w)) && !words.some((w) => HEAVY.test(w))) return false
  return true
}
