import { useQueryClient } from '@tanstack/react-query'
import type { AccountSummary } from '@shared/types'
import { invoke } from '@renderer/lib/ipc'
import { useAccounts } from '@renderer/queries/accounts'
import { toast } from '@renderer/stores/toast'
import { useUiStore } from '@renderer/stores/ui'
import { useT } from '@renderer/lib/i18n'
import { AccountSection } from '../AccountSection'
import { LinkButton, Note, SettingsPage } from '../ui/SettingsUi'

/** Settings › Accounts: every connected address with its colour, signature and style. */
export function AccountsPage(): React.JSX.Element {
  const t = useT()
  const queryClient = useQueryClient()
  const accounts = useAccounts()
  const setAddAccountOpen = useUiStore((s) => s.setAddAccountOpen)
  const remove = (a: AccountSummary): void => {
    void invoke('accounts:remove', { accountId: a.id }).then(() => {
      toast.info(t('toastDisconnected', { addr: a.email }))
      void queryClient.invalidateQueries({ queryKey: ['accounts'] })
    })
  }
  const list = accounts.data ?? []
  return (
    <SettingsPage title={t('setAccounts')} sub={t('setAccountsPageSub')}>
      {list.map((a) => (
        <AccountSection key={a.id} account={a} onRemove={() => remove(a)} />
      ))}
      {list.length === 0 && <Note>{t('setNoAccounts')}</Note>}
      <div className="sadd" data-setting="accounts">
        <LinkButton onClick={() => setAddAccountOpen(true)}>+ {t('setAddAccount')}</LinkButton>
        <span>{t('setAddAccountDesc')}</span>
      </div>
    </SettingsPage>
  )
}
