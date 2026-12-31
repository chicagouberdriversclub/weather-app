import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

const iconFor = text => {
  const t=(text||'').toLowerCase()
  if(t.includes('thunder')) return '⛈️'
  if(t.includes('snow')||t.includes('flurr')) return '🌨️'
  if(t.includes('rain')||t.includes('shower')||t.includes('drizzle')) return '🌧️'
  if(t.includes('fog')) return '🌫️'
  if(t.includes('cloud')) return t.includes('partly')||t.includes('mostly sunny')?'🌤️':'☁️'
  if(t.includes('sunny')||t.includes('clear')) return '☀️'
  return '🌡️'
}
const precip = p => p?.probabilityOfPrecipitation?.value ?? 0

function App(){
  const [zip,setZip]=useState(localStorage.getItem('weatherZip')||'60619')
  const [place,setPlace]=useState(null)
  const [hourly,setHourly]=useState([])
  const [daily,setDaily]=useState([])
  const [recent,setRecent]=useState(()=>JSON.parse(localStorage.getItem('weatherRecent')||'[]'))
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [query,setQuery]=useState('')
  const [suggestions,setSuggestions]=useState([])

  async function load(z){
    const clean=z.trim()
    if(!/^\d{5}$/.test(clean)){setError('Enter a 5-digit ZIP code.');return}
    setLoading(true);setError('')
    try{
      const geoRes=await fetch(`https://api.zippopotam.us/us/${clean}`)
      if(!geoRes.ok) throw new Error('ZIP code not found.')
      const geo=await geoRes.json(); const p=geo.places[0]
      await loadCoords(p.latitude,p.longitude,{zip:clean,city:p['place name'],state:p['state abbreviation']})
      setZip(clean); localStorage.setItem('weatherZip',clean)
      const next=[clean,...recent.filter(x=>x!==clean)].slice(0,6); setRecent(next); localStorage.setItem('weatherRecent',JSON.stringify(next))
    }catch(e){setError(e.message||'Could not load weather.')}finally{setLoading(false)}
  }
  async function loadCoords(lat,lon,label){
      const pointRes=await fetch(`https://api.weather.gov/points/${lat},${lon}`)
      if(!pointRes.ok) throw new Error('National Weather Service did not answer for that ZIP.')
      const point=await pointRes.json()
      const [hourRes,dayRes]=await Promise.all([fetch(point.properties.forecastHourly),fetch(point.properties.forecast)])
      if(!hourRes.ok||!dayRes.ok) throw new Error('Forecast could not be loaded.')
      const hourData=await hourRes.json(); const dayData=await dayRes.json()
      setPlace(label)
      setHourly(hourData.properties.periods); setDaily(dayData.properties.periods)
  }
  async function searchCity(q){
    setQuery(q)
    if(q.trim().length<2 || /^\d+$/.test(q.trim())){setSuggestions([]);return}
    try{
      const r=await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`)
      const d=await r.json()
      setSuggestions((d.results||[]).filter(x=>x.country_code==='US'))
    }catch{setSuggestions([])}
  }
  async function pickCity(c){
    setSuggestions([]); setQuery(`${c.name}, ${c.admin1||''}`); setLoading(true); setError('')
    try{ await loadCoords(c.latitude,c.longitude,{zip:'',city:c.name,state:c.admin1||''}) }
    catch(e){setError(e.message||'Could not load weather.')} finally{setLoading(false)}
  }
  useEffect(()=>{load(zip)},[])
  const current=hourly[0]
  return <main>
    <header><h1>Weather by ZIP or City</h1><p>Enter any U.S. ZIP code, or type a city and state, for current weather and the outlook ahead.</p></header>
    <form onSubmit={e=>{e.preventDefault();load(zip)}}>
      <label htmlFor="zip">ZIP code</label>
      <div className="search"><input id="zip" inputMode="numeric" maxLength="5" value={zip} onChange={e=>setZip(e.target.value.replace(/\D/g,''))} placeholder="60619"/><button disabled={loading}>{loading?'Loading…':'Get Weather'}</button></div>
    </form>
    <form onSubmit={e=>e.preventDefault()}>
      <label htmlFor="city">City, State</label>
      <div className="search"><input id="city" value={query} onChange={e=>searchCity(e.target.value)} placeholder="Chicago, Illinois" autoComplete="off"/><button type="button" disabled={loading||!query.trim()} onClick={async()=>{if(suggestions[0]){pickCity(suggestions[0])}else{await searchCity(query)}}}>{loading?'Loading…':'Get Weather'}</button></div>
      {suggestions.length>0 && <div className="recent">{suggestions.map(c=><button type="button" key={c.id} onClick={()=>pickCity(c)}>{c.name}, {c.admin1}</button>)}</div>}
    </form>
    {recent.length>0 && <div className="recent">{recent.map(z=><button key={z} onClick={()=>load(z)}>{z}</button>)}</div>}
    {error && <p className="error">{error}</p>}
    {place && current && <>
      <section className="hero">
        <h2>{place.city}, {place.state} {place.zip}</h2>
        <p>{current.shortForecast}</p>
        <div className="temp"><span>{iconFor(current.shortForecast)}</span>{current.temperature}°{current.temperatureUnit}</div>
        <div className="stats">
          <div><b>{precip(current)}%</b><span>Precipitation</span></div>
          <div><b>{current.relativeHumidity?.value ?? '—'}%</b><span>Humidity</span></div>
          <div><b>{current.windSpeed}</b><span>Wind {current.windDirection}</span></div>
          <div><b>{new Date(current.startTime).toLocaleTimeString([], {hour:'numeric'})}</b><span>Forecast hour</span></div>
        </div>
      </section>
      <section><h2>Next 12 hours</h2><div className="hours">{hourly.slice(0,12).map(p=><article key={p.startTime}><span>{new Date(p.startTime).toLocaleTimeString([], {hour:'numeric'})}</span><strong>{iconFor(p.shortForecast)}</strong><b>{p.temperature}°</b><small>{precip(p)}% precip.</small></article>)}</div></section>
      <section><h2>Forecast</h2><div className="days">{daily.map(p=><article key={p.startTime}><div><b>{p.name}</b><span>{p.shortForecast}</span></div><strong>{iconFor(p.shortForecast)}</strong><div className="range">{p.temperature}°{p.temperatureUnit}</div><div>{precip(p)}% precip.</div></article>)}</div></section>
      <footer>Forecast: National Weather Service (weather.gov). ZIP lookup: Zippopotam.us. City lookup: Open-Meteo.</footer>
    </>}
  </main>
}
createRoot(document.getElementById('root')).render(<App/>)
