import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import './App.css'
import { supabase } from './lib/supabase'
import { VideoMakerStudio } from './features/video-maker/VideoMakerStudio'
import { isVideoProject } from './features/video-maker/videoTypes'
import { projectFields, type CreativeProject } from './types/project'

type ProjectType = 'AI Video' | 'AI Animation' | 'AI Game' | 'Character Creation' | 'Other'

type ProjectModalMode = 'create' | 'edit' | 'open' | null

const projectTypes: ProjectType[] = [
  'AI Video',
  'AI Animation',
  'AI Game',
  'Character Creation',
  'Other',
]

function formatProjectDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authStatus, setAuthStatus] = useState('Checking...')
  const [projectsApiStatus, setProjectsApiStatus] = useState('Not tested')
  const [activeTab, setActiveTab] = useState('Overview')
  const [message, setMessage] = useState('')
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [authMessageType, setAuthMessageType] = useState<'error' | 'success'>('error')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [projects, setProjects] = useState<CreativeProject[]>([])
  const [projectsLoading, setProjectsLoading] = useState(true)
  const [projectsError, setProjectsError] = useState('')
  const [projectsReloadKey, setProjectsReloadKey] = useState(0)
  const [activeVideoProjectId, setActiveVideoProjectId] = useState<string | null>(null)
  const [videoEditorKey, setVideoEditorKey] = useState(0)
  const [projectModalMode, setProjectModalMode] = useState<ProjectModalMode>(null)
  const [selectedProject, setSelectedProject] = useState<CreativeProject | null>(null)
  const [projectTitle, setProjectTitle] = useState('')
  const [projectDescription, setProjectDescription] = useState('')
  const [projectType, setProjectType] = useState<ProjectType>('AI Video')
  const [projectFormError, setProjectFormError] = useState('')
  const [isSavingProject, setIsSavingProject] = useState(false)
  const menu = ['Overview', 'AI Video Maker', 'AI Game Maker', 'Characters', 'My Projects']

  useEffect(() => {
    let isActive = true
    let receivedAuthEvent = false

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      receivedAuthEvent = true
      if (!isActive) return

      setSession(nextSession)
      setAuthStatus(nextSession ? 'Authenticated' : 'Not signed in')
    })

    supabase.auth.getSession().then(({ data, error }) => {
      if (!isActive || receivedAuthEvent) return

      if (error) {
        setAuthStatus('Session check failed')
        setAuthMessage(`Unable to restore your session: ${error.message}`)
        setAuthMessageType('error')
        return
      }

      setSession(data.session)
      setAuthStatus(data.session ? 'Authenticated' : 'Not signed in')
    }).catch((error: unknown) => {
      if (!isActive || receivedAuthEvent) return

      const details = error instanceof Error ? error.message : 'Unknown error'
      setAuthStatus('Session check failed')
      setAuthMessage(`Unable to restore your session: ${details}`)
      setAuthMessageType('error')
    })

    return () => {
      isActive = false
      subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user.id
  const activeVideoProject =
    projects.find((project) => project.id === activeVideoProjectId) ?? null

  useEffect(() => {
    let isActive = true

    const testProjectsConnection = async () => {
      if (!userId) {
        setProjectsApiStatus('Not tested')
        return
      }

      try {
        const { data, error } = await supabase
          .from('projects')
          .select('id')
          .eq('user_id', userId)
          .limit(1)

        if (!isActive) return

        if (error) {
          setProjectsApiStatus(`Connection error: ${error.message}`)
          return
        }

        setProjectsApiStatus(
          `Connected — projects table accessible (${data?.length ?? 0} records returned)`
        )
      } catch (error: unknown) {
        if (!isActive) return
        const details = error instanceof Error ? error.message : 'Unknown error'
        setProjectsApiStatus(`Connection error: ${details}`)
      }
    }

    void testProjectsConnection()
    return () => {
      isActive = false
    }
  }, [userId])

  useEffect(() => {
    let isActive = true

    const loadProjects = async () => {
      if (!userId) {
        setProjects([])
        setProjectsLoading(false)
        setProjectsError('')
        return
      }

      setProjectsLoading(true)
      setProjectsError('')

      try {
        const { data, error } = await supabase
          .from('projects')
          .select(projectFields)
          .eq('user_id', userId)
          .order('created_at', { ascending: false })

        if (!isActive) return

        if (error) {
          setProjectsError(error.message)
          setProjects([])
          return
        }

        setProjects(data ?? [])
      } catch (error: unknown) {
        if (!isActive) return
        const details = error instanceof Error ? error.message : 'Unknown error'
        setProjectsError(`Unable to load projects: ${details}`)
        setProjects([])
      } finally {
        if (isActive) setProjectsLoading(false)
      }
    }

    void loadProjects()

    return () => {
      isActive = false
    }
  }, [userId, projectsReloadKey])

  const handleAuthSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthMessage('')

    if (authMode === 'sign-up' && password !== confirmPassword) {
      setAuthMessage('Passwords do not match.')
      setAuthMessageType('error')
      return
    }

    setIsSubmitting(true)

    try {
      if (authMode === 'sign-up') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        })

        if (error) {
          setAuthMessage(error.message)
          setAuthMessageType('error')
          return
        }

        if (data.session) {
          setSession(data.session)
          setAuthStatus('Authenticated')
          setAuthMessage('Your account was created and you are signed in.')
        } else {
          setAuthMessage('Account created. Check your email to confirm your address, then sign in.')
        }
        setAuthMessageType('success')
        return
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        setAuthMessage(error.message)
        setAuthMessageType('error')
        return
      }

      setSession(data.session)
      setAuthStatus('Authenticated')
      setAuthMessageType('success')
      setAuthMessage('Signed in successfully.')
    } catch (error: unknown) {
      const details = error instanceof Error ? error.message : 'Unknown error'
      setAuthMessage(`Authentication failed: ${details}`)
      setAuthMessageType('error')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSignOut = async () => {
    setAuthMessage('')

    try {
      const { error } = await supabase.auth.signOut()

      if (error) {
        setAuthMessage(error.message)
        setAuthMessageType('error')
        return
      }

      setSession(null)
      setAuthStatus('Not signed in')
      setActiveVideoProjectId(null)
    } catch (error: unknown) {
      const details = error instanceof Error ? error.message : 'Unknown error'
      setAuthMessage(`Sign out failed: ${details}`)
      setAuthMessageType('error')
    }
  }

  const openProjectModal = (mode: Exclude<ProjectModalMode, null>, project?: CreativeProject) => {
    setSelectedProject(project ?? null)
    setProjectTitle(project?.title ?? '')
    setProjectDescription(project?.description ?? '')
    setProjectType(
      projectTypes.find((type) => type === project?.project_type) ?? 'Other'
    )
    setProjectFormError('')
    setProjectModalMode(mode)
  }

  const closeProjectModal = () => {
    if (isSavingProject) return
    setProjectModalMode(null)
    setSelectedProject(null)
    setProjectFormError('')
  }

  const handleProjectSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setProjectFormError('')

    if (!session?.user.id) {
      setProjectFormError('Your session has expired. Sign in again to save this project.')
      return
    }

    const title = projectTitle.trim()
    if (!title) {
      setProjectFormError('Project name is required.')
      return
    }

    setIsSavingProject(true)

    try {
      if (projectModalMode === 'create') {
        const { data, error } = await supabase
          .from('projects')
          .insert({
            user_id: session.user.id,
            title,
            description: projectDescription.trim() || null,
            project_type: projectType,
            status: 'draft',
          })
          .select(projectFields)
          .single()

        if (error) {
          setProjectFormError(error.message)
          return
        }

        setProjects((current) =>
          [data, ...current].sort(
            (first, second) =>
              new Date(second.created_at).getTime() - new Date(first.created_at).getTime()
          )
        )
        setProjectsReloadKey((key) => key + 1)
        setMessage(`Project "${data.title}" created.`)
      } else if (projectModalMode === 'edit' && selectedProject) {
        const { data, error } = await supabase
          .from('projects')
          .update({
            title,
            description: projectDescription.trim() || null,
          })
          .eq('id', selectedProject.id)
          .eq('user_id', session.user.id)
          .select(projectFields)
          .single()

        if (error) {
          setProjectFormError(error.message)
          return
        }

        setProjects((current) =>
          current
            .map((project) => (project.id === data.id ? data : project))
            .sort(
              (first, second) =>
                new Date(second.created_at).getTime() - new Date(first.created_at).getTime()
            )
        )
        setMessage(`Project "${data.title}" updated.`)
      }

      setProjectModalMode(null)
      setSelectedProject(null)
    } catch (error: unknown) {
      const details = error instanceof Error ? error.message : 'Unknown error'
      setProjectFormError(`Unable to save project: ${details}`)
    } finally {
      setIsSavingProject(false)
    }
  }

  const handleDeleteProject = async (project: CreativeProject) => {
    if (!session?.user.id) {
      setMessage('Your session has expired. Sign in again to manage projects.')
      return
    }

    const confirmed = window.confirm(`Delete "${project.title}"? This cannot be undone.`)
    if (!confirmed) return

    setMessage('')

    try {
      const { data, error } = await supabase
        .from('projects')
        .delete()
        .eq('id', project.id)
        .eq('user_id', session.user.id)
        .select('id')
        .maybeSingle()

      if (error) {
        setMessage(`Unable to delete project: ${error.message}`)
        return
      }

      if (!data) {
        setMessage('Project was not deleted; it may no longer be available.')
        return
      }

      setProjects((current) => current.filter((item) => item.id !== project.id))
      if (activeVideoProjectId === project.id) setActiveVideoProjectId(null)
      setMessage(`Project "${project.title}" deleted.`)
    } catch (error: unknown) {
      const details = error instanceof Error ? error.message : 'Unknown error'
      setMessage(`Unable to delete project: ${details}`)
    }
  }

  if (!session) {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <div className="auth-brand">
            <div className="brand-icon">W</div>
            <div>
              <h1>WonderMotion</h1>
              <span>AI CREATIVE STUDIO</span>
            </div>
          </div>

          {authStatus === 'Checking...' ? (
            <p className="auth-loading">Checking your session...</p>
          ) : (
            <>
              <h2>{authMode === 'sign-in' ? 'Welcome back' : 'Create your account'}</h2>
              <p className="auth-description">
                {authMode === 'sign-in'
                  ? 'Sign in to continue to your creative workspace.'
                  : 'Register to start creating with WonderMotion AI.'}
              </p>

              {authMessage && (
                <div className={`auth-message ${authMessageType}`} role="alert">
                  {authMessage}
                </div>
              )}

              <form className="auth-form" onSubmit={handleAuthSubmit}>
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />

                <label htmlFor="auth-password">Password</label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={authMode === 'sign-in' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />

                {authMode === 'sign-up' && (
                  <>
                    <label htmlFor="auth-confirm-password">Confirm password</label>
                    <input
                      id="auth-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      required
                    />
                  </>
                )}

                <button className="auth-submit" type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? 'Please wait...'
                    : authMode === 'sign-in'
                      ? 'Sign in'
                      : 'Create account'}
                </button>
              </form>

              <p className="auth-switch">
                {authMode === 'sign-in' ? "Don't have an account?" : 'Already have an account?'}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode(authMode === 'sign-in' ? 'sign-up' : 'sign-in')
                    setAuthMessage('')
                    setPassword('')
                    setConfirmPassword('')
                  }}
                >
                  {authMode === 'sign-in' ? 'Create account' : 'Sign in'}
                </button>
              </p>
            </>
          )}
        </section>
      </main>
    )
  }

  const userEmail = session.user.email ?? ''

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">W</div>
          <div>
            <h2>WonderMotion</h2>
            <span>AI CREATIVE STUDIO</span>
          </div>
        </div>

        <p className="menu-label">WORKSPACE</p>
        <nav>
          {menu.map((item) => (
            <button
              key={item}
              className={`nav-item ${activeTab === item ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(item)
                setMessage('')
              }}
            >
              {item === 'Overview' ? '⌂' :
               item === 'AI Video Maker' ? '▶' :
               item === 'AI Game Maker' ? '◇' :
               item === 'Characters' ? '♙' : '▤'}
              <span>{item}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="plan-card">
            <span>YOUR CREATIVE JOURNEY</span>
            <h3>Imagine more.</h3>
            <p>Bring your ideas to life with WonderMotion AI.</p>
          </div>
          <div className="profile">
            <div className="avatar">W</div>
            <div>
              <strong>My Workspace</strong>
              <small>{userEmail}</small>
            </div>
          </div>
        </div>
      </aside>

     <main className="main-content">
  <header className="topbar">
    <div className="topbar-heading">
      <span>Workspace</span>
      <strong>{activeTab}</strong>
    </div>
    <div className="topbar-actions">
      <div
        className="account-status"
        title={`${authStatus} · ${projectsApiStatus}`}
      >
        <span className="status-dot"></span>
        <span>{authStatus}</span>
      </div>
      <div className="avatar" aria-label={`Signed in as ${userEmail}`}>W</div>
      <button className="sign-out-button" type="button" onClick={handleSignOut}>
        Sign out
      </button>
    </div>
  </header>

  {authMessage && (
    <div className="notice auth-dashboard-message" role="alert">
      {authMessage}
    </div>
  )}

  {activeTab === 'AI Video Maker' ? (
    <VideoMakerStudio
      key={videoEditorKey}
      userId={session.user.id}
      project={activeVideoProject}
      projects={projects}
      projectsLoading={projectsLoading}
      projectsError={projectsError}
      onRetryProjects={() => setProjectsReloadKey((key) => key + 1)}
      onProjectSaved={(savedProject) => {
        setProjects((current) =>
          [savedProject, ...current.filter((item) => item.id !== savedProject.id)].sort(
            (first, second) =>
              new Date(second.created_at).getTime() - new Date(first.created_at).getTime()
          )
        )
        setActiveVideoProjectId(savedProject.id)
        setProjectsReloadKey((key) => key + 1)
      }}
      onSelectProject={(selectedProject) => {
        setActiveVideoProjectId(selectedProject?.id ?? null)
        setVideoEditorKey((key) => key + 1)
      }}
    />
  ) : (
    <>
        <section className="welcome">
          <div>
            <span className="eyebrow">YOUR IMAGINATION, UNLIMITED</span>
            <h1>Make something <span>amazing.</span></h1>
            <p>Turn your ideas into videos, animations, characters and games.</p>
          </div>
          <div className="welcome-symbol">✦</div>
        </section>

        <section className="creation-section">
          <div className="section-heading">
            <div>
              <h2>What would you like to create?</h2>
              <p>Choose a creative studio to get started.</p>
            </div>
          </div>

          <div className="creation-grid">
            <button className="creation-card video-card" onClick={() => {
              setActiveTab('AI Video Maker')
              setMessage('')
            }}>
              <div className="card-icon">▶</div>
              <span className="card-tag">VIDEO STUDIO</span>
              <h3>AI Video Maker</h3>
              <p>Transform your ideas into cinematic videos, animations and stories.</p>
              <span className="card-link">Explore video creation →</span>
            </button>

            <button className="creation-card game-card" onClick={() => {
              setActiveTab('AI Game Maker')
              setMessage('Your AI Game Maker workspace is ready for development.')
            }}>
              <div className="card-icon">◇</div>
              <span className="card-tag">GAME STUDIO</span>
              <h3>AI Game Maker</h3>
              <p>Imagine characters, worlds and playable games from your ideas.</p>
              <span className="card-link">Explore game creation →</span>
            </button>

            <button className="creation-card character-card" onClick={() => {
              setActiveTab('Characters')
              setMessage('Your Character Studio is ready for development.')
            }}>
              <div className="card-icon">♙</div>
              <span className="card-tag">CHARACTER STUDIO</span>
              <h3>Character Creator</h3>
              <p>Develop original characters and keep their appearance consistent.</p>
              <span className="card-link">Create characters →</span>
            </button>
          </div>
        </section>

        <section className="projects-section">
          <div className="section-heading">
            <div>
              <h2>My creative workspace</h2>
              <p>Your saved creative projects.</p>
            </div>
            <button
              className="new-project"
              onClick={() => {
                setActiveTab('My Projects')
                setMessage('')
                openProjectModal('create')
              }}
            >
              + New project
            </button>
          </div>

          {message && <div className="notice">{message}</div>}

          {projectsLoading && projects.length === 0 ? (
            <div className="empty-state" role="status">
              <p>Loading your projects...</p>
            </div>
          ) : projectsError ? (
            <div className="project-error" role="alert">
              <p>We couldn't load your projects: {projectsError}</p>
              <button type="button" onClick={() => setProjectsReloadKey((key) => key + 1)}>
                Try again
              </button>
            </div>
          ) : projects.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">✧</div>
              <h3>Your next big idea starts here.</h3>
              <p>You haven't created any projects yet. Choose a studio above to begin.</p>
            </div>
          ) : (
            <>
              {projectsLoading && <p className="projects-refreshing" role="status">Refreshing projects...</p>}
              <div className="project-grid">
                {projects.map((project) => (
                  <article className="project-card" key={project.id}>
                    <div className="project-card-heading">
                      <div>
                        <h3>{project.title}</h3>
                        <span className="project-type">{project.project_type}</span>
                      </div>
                      <span className="project-status">{project.status}</span>
                    </div>
                    <p className="project-description">
                      {project.description || 'No description provided.'}
                    </p>
                    <p className="project-date">Created {formatProjectDate(project.created_at)}</p>
                    <div className="project-actions">
                      <button type="button" onClick={() => openProjectModal('open', project)}>
                        Open
                      </button>
                      <button type="button" onClick={() => openProjectModal('edit', project)}>
                        Edit
                      </button>
                      <button
                        className="delete-project"
                        type="button"
                        onClick={() => void handleDeleteProject(project)}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>

        <footer>© 2026 WonderMotion AI · Imagine. Create. Experience.</footer>
    </>
  )}
      </main>

      {projectModalMode && (
        <div className="project-modal-backdrop">
          <section
            className="project-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
          >
            <div className="project-modal-heading">
              <h2 id="project-modal-title">
                {projectModalMode === 'create'
                  ? 'Create a project'
                  : projectModalMode === 'edit'
                    ? 'Edit project'
                    : selectedProject?.title}
              </h2>
              <button
                className="project-modal-close"
                type="button"
                aria-label="Close project dialog"
                onClick={closeProjectModal}
              >
                ×
              </button>
            </div>

            {projectModalMode === 'open' && selectedProject ? (
              <div className="project-details">
                <p>{selectedProject.description || 'No description provided.'}</p>
                <dl>
                  <div>
                    <dt>Project type</dt>
                    <dd>{selectedProject.project_type}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{selectedProject.status}</dd>
                  </div>
                  <div>
                    <dt>Created</dt>
                    <dd>{formatProjectDate(selectedProject.created_at)}</dd>
                  </div>
                </dl>
                {isVideoProject(selectedProject) && (
                  <button
                    className="project-secondary-button"
                    type="button"
                    onClick={() => {
                      setActiveVideoProjectId(selectedProject.id)
                      setVideoEditorKey((key) => key + 1)
                      setActiveTab('AI Video Maker')
                      setProjectModalMode(null)
                      setSelectedProject(null)
                    }}
                  >
                    Continue in Video Maker
                  </button>
                )}
                <button className="project-secondary-button" type="button" onClick={closeProjectModal}>
                  Close
                </button>
              </div>
            ) : (
              <form className="project-form" onSubmit={handleProjectSubmit}>
                <label htmlFor="project-title">Project name</label>
                <input
                  id="project-title"
                  type="text"
                  value={projectTitle}
                  onChange={(event) => setProjectTitle(event.target.value)}
                  required
                  autoFocus
                />

                <label htmlFor="project-description">Description (optional)</label>
                <textarea
                  id="project-description"
                  value={projectDescription}
                  onChange={(event) => setProjectDescription(event.target.value)}
                  rows={4}
                />

                {projectModalMode === 'create' ? (
                  <>
                    <label htmlFor="project-type">Project type</label>
                    <select
                      id="project-type"
                      value={projectType}
                      onChange={(event) => {
                        const selectedType = projectTypes.find(
                          (type) => type === event.currentTarget.value
                        )
                        if (selectedType) setProjectType(selectedType)
                      }}
                    >
                      {projectTypes.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <p className="project-edit-type">
                    Project type: <strong>{selectedProject?.project_type}</strong>
                  </p>
                )}

                {projectFormError && (
                  <div className="project-form-error" role="alert">
                    {projectFormError}
                  </div>
                )}

                <div className="project-modal-actions">
                  <button
                    className="project-secondary-button"
                    type="button"
                    onClick={closeProjectModal}
                    disabled={isSavingProject}
                  >
                    Cancel
                  </button>
                  <button className="new-project" type="submit" disabled={isSavingProject}>
                    {isSavingProject
                      ? 'Saving...'
                      : projectModalMode === 'create'
                        ? 'Create project'
                        : 'Save changes'}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

export default App
