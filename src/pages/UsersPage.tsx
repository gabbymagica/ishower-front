import { useEffect, useState } from 'react';
import type { AuthSession, StaffUser, Station, UserRole } from '../types/domain.ts';
import { useResource } from '../hooks/useResource.ts';
import {
  createStaffUser,
  formatRoleLabel,
  isSuperAdmin,
  listStaffUsers,
  updateStaffUser,
} from '../services/auth-service.ts';
import { Icon } from '../components/Icon.tsx';
import { Badge, ConfirmModal, PageHeading } from '../components/ui.tsx';

type StaffRoleCreate = 'SUPER_ADMIN' | 'PARTNER_MANAGER' | 'PARTNER_OPERATOR';
type RoleFilter = 'ALL' | UserRole;

export function UsersPage({ session }: { session: AuthSession }) {
  const isAdmin = isSuperAdmin(session);
  const { state: stationsState } = useResource('stations');
  const stations: readonly Station[] =
    stationsState.status === 'success' ? stationsState.data : [];

  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');

  // Create form
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<StaffRoleCreate>('PARTNER_OPERATOR');
  const [stationId, setStationId] = useState(session.stationId ?? '');
  const [submitting, setSubmitting] = useState(false);

  // Edit modal
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('PARTNER_MANAGER');
  const [editStationId, setEditStationId] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Toggle active confirm
  const [confirmToggleUser, setConfirmToggleUser] = useState<StaffUser | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  async function loadUsers() {
    setLoading(true);
    setError(null);
    try {
      const data = await listStaffUsers({
        q: debouncedSearch || undefined,
        role: roleFilter !== 'ALL' ? roleFilter : undefined,
        limit: 100,
      });
      setUsers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar usuários.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, [debouncedSearch, roleFilter]);

  useEffect(() => {
    if (!isAdmin && session.stationId) {
      setStationId(session.stationId);
      return;
    }
    const firstId = stations[0]?.id;
    if (!stationId && firstId) {
      setStationId(firstId);
    }
  }, [isAdmin, session.stationId, stations, stationId]);

  const needsStationForCreate = role === 'PARTNER_MANAGER' || role === 'PARTNER_OPERATOR';
  const needsStationForEdit = editRole === 'PARTNER_MANAGER' || editRole === 'PARTNER_OPERATOR';

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const targetStationId = isAdmin ? stationId : session.stationId;
      const created = await createStaffUser({
        name,
        email,
        password,
        role: isAdmin ? role : role === 'SUPER_ADMIN' ? 'PARTNER_OPERATOR' : role,
        stationId: needsStationForCreate ? targetStationId : undefined,
      });
      setUsers((prev) => [...prev, created]);
      setSuccess(
        `Usuário "${created.name}" (${formatRoleLabel(created.role)}) cadastrado com sucesso.`,
      );
      setName('');
      setEmail('');
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cadastrar usuário.');
    } finally {
      setSubmitting(false);
    }
  }

  function openEditModal(user: StaffUser) {
    setEditingUser(user);
    setEditName(user.name);
    setEditRole(user.role);
    setEditStationId(
      isAdmin ? user.stationId || stations[0]?.id || '' : session.stationId || user.stationId || '',
    );
    setEditPassword('');
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser || savingEdit) return;
    setError(null);
    setSuccess(null);
    setSavingEdit(true);
    try {
      const targetStationId = isAdmin ? editStationId : session.stationId || editStationId;
      const updated = await updateStaffUser(editingUser.id, {
        name: editName.trim(),
        role: editRole,
        stationId: needsStationForEdit ? targetStationId : undefined,
        password: editPassword.trim() || undefined,
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccess(`Dados de "${updated.name}" atualizados com sucesso.`);
      setEditingUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar usuário.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleActive(user: StaffUser) {
    setError(null);
    setSuccess(null);
    setSavingEdit(true);
    try {
      const updated = await updateStaffUser(user.id, { active: !user.active });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccess(
        updated.active
          ? `Conta "${updated.name}" reativada com sucesso.`
          : `Conta "${updated.name}" desativada.`,
      );
      setConfirmToggleUser(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao alterar status do usuário.');
      setConfirmToggleUser(null);
    } finally {
      setSavingEdit(false);
    }
  }

  const query = search.trim().toLocaleLowerCase('pt-BR');
  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
    if (!query) return true;
    return (
      u.name.toLocaleLowerCase('pt-BR').includes(query) ||
      u.email.toLocaleLowerCase('pt-BR').includes(query) ||
      (u.stationName ?? '').toLocaleLowerCase('pt-BR').includes(query) ||
      formatRoleLabel(u.role).toLocaleLowerCase('pt-BR').includes(query)
    );
  });

  function badgeToneForRole(r: UserRole) {
    if (r === 'SUPER_ADMIN') return 'blue' as const;
    if (r === 'PARTNER_MANAGER') return 'amber' as const;
    if (r === 'PARTNER_OPERATOR') return 'green' as const;
    return 'neutral' as const;
  }

  return (
    <>
      <PageHeading
        eyebrow="CONTROLE DE ACESSO"
        title={isAdmin ? 'Usuários, Gerentes e Operadores' : 'Equipe do Posto'}
        description={
          isAdmin
            ? 'Cadastre gerentes, operadores vinculados a qualquer unidade ou administradores gerais com acesso total à rede.'
            : `Cadastre e gerencie operadores ou novos gerentes vinculados a ${session.stationName || 'seu posto credenciado'}.`
        }
        action={
          <button type="button" className="button button-secondary" onClick={loadUsers}>
            Atualizar lista
          </button>
        }
      />

      <section className="panel panel-padded">
        <div className="panel-heading panel-heading-inline">
          <div>
            <h2>Cadastrar Novo Membro da Equipe</h2>
            <p>
              {isAdmin
                ? 'Gerentes editam e administram seu posto; operadores validam QR Codes na recepção; administradores gerem toda a rede.'
                : `Novas contas serão vinculadas automaticamente a ${session.stationName || 'seu posto'}.`}
            </p>
          </div>
          <Badge tone="blue">Permissões por Cargo</Badge>
        </div>

        {error && (
          <div className="alert-banner alert-banner-error" role="alert">
            <span>{error}</span>
            <button type="button" className="text-button" onClick={() => setError(null)}>
              Fechar
            </button>
          </div>
        )}
        {success && (
          <div className="alert-banner alert-banner-success" role="status">
            <span>{success}</span>
            <button type="button" className="text-button" onClick={() => setSuccess(null)}>
              Fechar
            </button>
          </div>
        )}

        <form onSubmit={handleCreate} className="form-grid-2">
          <div className="form-field">
            <label htmlFor="new-user-name">Nome completo</label>
            <input
              id="new-user-name"
              type="text"
              required
              placeholder="Ex: Marcos Gerente"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="new-user-email">E-mail de acesso</label>
            <input
              id="new-user-email"
              type="email"
              required
              placeholder="Ex: gerente@empresa.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="new-user-role">Cargo / Nível de Permissão</label>
            <select
              id="new-user-role"
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRoleCreate)}
            >
              <option value="PARTNER_OPERATOR">Operador de Posto (Recepção e QR Code)</option>
              <option value="PARTNER_MANAGER">Gerente de Posto (Gestão da Unidade)</option>
              {isAdmin && (
                <option value="SUPER_ADMIN">Administrador Geral (Acesso Total)</option>
              )}
            </select>
          </div>

          {needsStationForCreate ? (
            isAdmin ? (
              <div className="form-field">
                <label htmlFor="new-user-station">Posto Vinculado</label>
                <select
                  id="new-user-station"
                  value={stationId}
                  onChange={(e) => setStationId(e.target.value)}
                  required
                >
                  {stations.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="form-field">
                <label htmlFor="new-user-station-locked">Posto Vinculado</label>
                <input
                  id="new-user-station-locked"
                  type="text"
                  disabled
                  value={session.stationName || 'Posto vinculado'}
                />
              </div>
            )
          ) : (
            <div className="form-field">
              <label htmlFor="new-user-scope">Escopo de Acesso</label>
              <input
                id="new-user-scope"
                type="text"
                disabled
                value="Todos os postos e módulos do portal"
              />
            </div>
          )}

          <div className="form-field">
            <label htmlFor="new-user-password">Senha inicial</label>
            <input
              id="new-user-password"
              type="password"
              required
              minLength={6}
              placeholder="Mínimo 6 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div className="form-actions-end">
            <button type="submit" className="button button-primary" disabled={submitting}>
              <Icon name="plus" size={17} />
              {submitting ? 'Cadastrando...' : 'Cadastrar Usuário'}
            </button>
          </div>
        </form>
      </section>

      <section className="panel records-panel">
        <div className="panel-heading">
          <div>
            <h2>Usuários Registrados</h2>
            <p>
              {isAdmin
                ? 'Contas de administração, gerência, operadores de recepção e motoristas cadastrados.'
                : `Gerentes e operadores vinculados a ${session.stationName || 'seu posto credenciado'}.`}
            </p>
          </div>
        </div>

        <div className="table-toolbar">
          <div className="toolbar-left">
            <div className="search-field">
              <Icon name="search" size={17} />
              <input
                aria-label="Pesquisar usuários"
                placeholder="Pesquisar por nome, e-mail ou posto"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="filter-tabs" role="group" aria-label="Filtrar usuários por cargo">
              {(isAdmin
                ? ([
                    { key: 'ALL', label: 'Todos' },
                    { key: 'SUPER_ADMIN', label: 'Admins' },
                    { key: 'PARTNER_MANAGER', label: 'Gerentes' },
                    { key: 'PARTNER_OPERATOR', label: 'Operadores' },
                    { key: 'DRIVER', label: 'Motoristas' },
                  ] as const)
                : ([
                    { key: 'ALL', label: 'Todos' },
                    { key: 'PARTNER_MANAGER', label: 'Gerentes' },
                    { key: 'PARTNER_OPERATOR', label: 'Operadores' },
                  ] as const)
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`filter-pill ${roleFilter === item.key ? 'active' : ''}`}
                  onClick={() => setRoleFilter(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <p className="table-toolbar-count">Exibindo {filteredUsers.length} usuário(s)</p>
        </div>

        <div className="table-scroll">
          <table className="records-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>E-mail</th>
                <th>Cargo</th>
                <th>Posto Vinculado</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="empty-state-cell">
                    <div className="resource-state">
                      <span className="spinner" />
                      <h3>Carregando usuários…</h3>
                    </div>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state-cell">
                    <div className="resource-state">
                      <h3>Nenhum usuário encontrado.</h3>
                      <p>Ajuste a pesquisa ou o filtro de cargo.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === session.userId;
                  return (
                    <tr key={u.id}>
                      <td data-label="Nome">
                        <div className="cell-primary">
                          {u.name} {isSelf ? '(Você)' : ''}
                        </div>
                      </td>
                      <td data-label="E-mail">{u.email}</td>
                      <td data-label="Cargo">
                        <Badge tone={badgeToneForRole(u.role)}>{formatRoleLabel(u.role)}</Badge>
                      </td>
                      <td data-label="Posto Vinculado">
                        {u.role === 'SUPER_ADMIN'
                          ? 'Acesso irrestrito (Toda a rede)'
                          : u.stationName || '—'}
                      </td>
                      <td data-label="Status">
                        <Badge tone={u.active ? 'green' : 'red'}>
                          {u.active ? 'Ativo' : 'Inativo'}
                        </Badge>
                      </td>
                      <td data-label="Ações">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="button button-secondary button-sm"
                            onClick={() => openEditModal(u)}
                          >
                            <Icon name="edit" size={14} />
                            Editar
                          </button>
                          <button
                            type="button"
                            className={`button button-sm ${u.active ? 'button-danger-outline' : 'button-primary'}`}
                            disabled={isSelf}
                            title={isSelf ? 'Você não pode desativar sua própria conta' : undefined}
                            onClick={() =>
                              u.active ? setConfirmToggleUser(u) : handleToggleActive(u)
                            }
                          >
                            {u.active ? 'Desativar' : 'Reativar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {editingUser && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditingUser(null);
          }}
        >
          <div className="modal-card modal-card-md">
            <div className="modal-header">
              <div>
                <span className="modal-eyebrow">EDITAR USUÁRIO</span>
                <h2 id="edit-user-title">{editingUser.name}</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Fechar edição de usuário"
                onClick={() => setEditingUser(null)}
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit}>
              <div className="modal-body">
                <div className="form-field">
                  <label htmlFor="edit-user-name">Nome completo</label>
                  <input
                    id="edit-user-name"
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="edit-user-email">E-mail</label>
                  <input id="edit-user-email" type="email" disabled value={editingUser.email} />
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label htmlFor="edit-user-role">Cargo</label>
                    <select
                      id="edit-user-role"
                      value={editRole}
                      disabled={editingUser.id === session.userId}
                      onChange={(e) => setEditRole(e.target.value as UserRole)}
                    >
                      {isAdmin && <option value="SUPER_ADMIN">Administrador Geral</option>}
                      <option value="PARTNER_MANAGER">Gerente de Posto</option>
                      <option value="PARTNER_OPERATOR">Operador de Posto</option>
                      {isAdmin && <option value="DRIVER">Motorista (Cliente)</option>}
                    </select>
                  </div>

                  {needsStationForEdit ? (
                    isAdmin ? (
                      <div className="form-field">
                        <label htmlFor="edit-user-station">Posto Vinculado</label>
                        <select
                          id="edit-user-station"
                          value={editStationId}
                          onChange={(e) => setEditStationId(e.target.value)}
                          required
                        >
                          {stations.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="form-field">
                        <label htmlFor="edit-user-station-locked">Posto Vinculado</label>
                        <input
                          id="edit-user-station-locked"
                          type="text"
                          disabled
                          value={session.stationName || 'Posto vinculado'}
                        />
                      </div>
                    )
                  ) : (
                    <div className="form-field">
                      <label htmlFor="edit-user-password">Nova senha (opcional)</label>
                      <input
                        id="edit-user-password"
                        type="password"
                        placeholder="Deixe vazio para manter a atual"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                {needsStationForEdit && (
                  <div className="form-field">
                    <label htmlFor="edit-user-password-staff">Nova senha (opcional)</label>
                    <input
                      id="edit-user-password-staff"
                      type="password"
                      placeholder="Deixe vazio para manter a senha atual"
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={savingEdit}
                  onClick={() => setEditingUser(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="button button-primary" disabled={savingEdit}>
                  <Icon name="check" size={16} />
                  {savingEdit ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmToggleUser && (
        <ConfirmModal
          eyebrow="DESATIVAR CONTA"
          title={`Desativar ${confirmToggleUser.name}?`}
          message="Esta conta perderá o acesso ao portal e ao aplicativo imediatamente, mas poderá ser reativada depois."
          confirmLabel="Confirmar desativação"
          danger
          busy={savingEdit}
          onConfirm={() => handleToggleActive(confirmToggleUser)}
          onCancel={() => setConfirmToggleUser(null)}
        />
      )}
    </>
  );
}
