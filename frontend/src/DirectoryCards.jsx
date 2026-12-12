import { CatalogPhoto } from './CatalogPhoto'
import { Building2, Stethoscope, UserRound } from 'lucide-react'

export function DirectoryCards({ records, type, localize, t }) {
  const isTeam = type === 'doctors'
  const Icon = isTeam ? Stethoscope : Building2

  return <div className="cards directory-cards">
    {records.map(record => <article key={record.id} className="card directory-card">
      <CatalogPhoto url={record.photoUrl} className={isTeam ? 'profile-photo' : undefined}
        fallback={isTeam ? <div className="catalog-photo profile-photo profile-placeholder" aria-hidden="true">
          <UserRound size={54} strokeWidth={1.15} />
        </div> : null} />
      <div className="directory-card-top">
        <span className="gem" aria-hidden="true"><Icon size={20} strokeWidth={1.65} /></span>
        {record.id.startsWith('demo-') && <span className="directory-sample">
          {isTeam ? t('team.example') : t('facilities.example')}
        </span>}
      </div>
      <h3>{localize(record, 'name')}</h3>
      <p className="directory-role">{localize(record, isTeam ? 'role' : 'category')}</p>
      {isTeam && <p className="directory-specialty">{localize(record, 'specialty')}</p>}
      <p className="directory-description">{localize(record, isTeam ? 'bio' : 'description')}</p>
    </article>)}
  </div>
}
