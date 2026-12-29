function clean(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function validGeo(geo) {
  const lat = Number(geo?.lat);
  const lng = Number(geo?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  return { "@type": "GeoCoordinates", latitude: lat, longitude: lng };
}

function postalAddress(item) {
  const address = item?.address && typeof item.address === "object" ? item.address : {};
  const street = clean(address.address_line1);
  const locality = clean(address.locality || item?.comune || item?.place);
  const region = clean(address.administrative_area);
  const postalCode = clean(address.postal_code);
  const country = clean(address.country_code) || "IT";
  if (!street && !locality && !region && !postalCode) return null;
  return {
    "@type": "PostalAddress",
    streetAddress: street || undefined,
    addressLocality: locality || undefined,
    addressRegion: region || undefined,
    postalCode: postalCode || undefined,
    addressCountry: country,
  };
}

function placeNode(item) {
  const address = postalAddress(item);
  const geo = validGeo(item?.geo);
  const name = clean(item?.place || item?.comune || item?.title);
  if (!name && !address && !geo) return null;
  return {
    "@type": "Place",
    name: name || undefined,
    address: address || undefined,
    geo: geo || undefined,
  };
}

function starRating(quality) {
  const match = String(quality || "").match(/(\d)/);
  if (!match) return null;
  return {
    "@type": "Rating",
    ratingValue: Number(match[1]),
    bestRating: 5,
  };
}

function omitEmpty(value) {
  if (Array.isArray(value)) {
    const next = value.map(omitEmpty).filter((entry) => entry !== undefined && entry !== null && entry !== "");
    return next.length ? next : undefined;
  }
  if (value && typeof value === "object") {
    const next = {};
    for (const [key, entry] of Object.entries(value)) {
      const cleaned = omitEmpty(entry);
      if (cleaned !== undefined && cleaned !== null && cleaned !== "") next[key] = cleaned;
    }
    return Object.keys(next).length ? next : undefined;
  }
  return value;
}

export function schemaForItem(item, canonicalBase) {
  const url = `${canonicalBase}${item.path || ""}`;
  const base = {
    "@context": "https://schema.org",
    name: clean(item.title),
    description: clean(item.seoDescription || item.summary || item.title),
    url,
    image: item.image || undefined,
  };
  const address = postalAddress(item);
  const geo = validGeo(item.geo);
  const telephone = clean(item.phone) || undefined;

  if (item.type === "evento") {
    return omitEmpty({
      ...base,
      "@type": "Event",
      startDate: item.start || undefined,
      endDate: item.end || undefined,
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: placeNode(item) || undefined,
      organizer: item.organizer ? { "@type": "Organization", name: clean(item.organizer) } : undefined,
    });
  }

  if (item.type === "struttura") {
    return omitEmpty({
      ...base,
      "@type": "LodgingBusiness",
      address: address || undefined,
      geo: geo || undefined,
      telephone,
      starRating: starRating(item.quality) || undefined,
    });
  }

  if (item.type === "luogo" || item.type === "percorso_outdoor" || item.type === "webcam") {
    return omitEmpty({
      ...base,
      "@type": "TouristAttraction",
      address: address || undefined,
      geo: geo || undefined,
      telephone,
    });
  }

  return omitEmpty({
    ...base,
    "@type": "WebPage",
  });
}
