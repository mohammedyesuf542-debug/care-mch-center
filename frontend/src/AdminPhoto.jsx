import { CatalogPhoto } from './CatalogPhoto'

const presets = [
  ['/mother-and-baby.jpg', 'Mother and newborn'],
  ['/images/eshururu-backdrop.jpg', 'Warm alcove']
]

export function PhotoFields({ url, setUrl, setFile, isDoctor = false }) {
  function chooseUrl(event) {
    setUrl(event.target.value)
    event.target.form.elements.photoFile.value = ''
    setFile(null)
  }
  return <div className="wide form-grid photo-fields">
    <label>Photo URL<input type="text" value={url} maxLength={2048} placeholder="https://… or an uploaded image"
      onChange={chooseUrl} /></label>
    <label>{isDoctor ? 'Upload profile photo (JPEG, PNG or WebP)' : 'Upload photo (JPEG, PNG or WebP)'}<input name="photoFile" type="file"
      accept="image/jpeg,image/png,image/webp" onChange={event => setFile(event.target.files[0] || null)} /></label>
    <label>Image preset<select value="" onChange={chooseUrl}>
      <option value="" disabled>Choose a preset</option>
      {presets.map(([path, title]) => <option key={path} value={path}>{title}</option>)}
    </select></label>
    <div className="photo-preview"><CatalogPhoto url={url} /></div>
  </div>
}

