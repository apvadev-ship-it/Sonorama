import React, { useEffect, useState } from "react";
import { Camera, ChevronDown, Link, UserRound } from "lucide-react";
import { churchApi } from "./church-client";
import type { Profile as ProfileData } from "./church-model";

async function compressPhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 8_000_000
  )
    throw Error("Elige una foto JPEG, PNG o WebP de hasta 8 MB.");
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) throw Error("El navegador no pudo preparar la foto.");
    const size = Math.min(image.width, image.height);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, 256, 256);
    context.drawImage(
      image,
      (image.width - size) / 2,
      (image.height - size) / 2,
      size,
      size,
      0,
      0,
      256,
      256,
    );
    return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
  } finally {
    image.close();
  }
}

export function Profile({ onSaved }: { onSaved?: () => Promise<void> }) {
  const [profile, setProfile] = useState<ProfileData>();
  const [photo, setPhoto] = useState<string | null>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [linkedAvailable, setLinkedAvailable] = useState(false);
  useEffect(() => {
    let active = true;
    churchApi
      .profile()
      .then((value) => {
        if (active) setProfile(value);
      })
      .catch((e) => {
        if (active) setStatus(e.message);
      });
    churchApi
      .features()
      .then((value) => {
        if (active) setLinkedAvailable(value.google);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const image =
    photo === undefined && profile?.hasPhoto
      ? "/api/church/profile/photo?v=" + profile.photoVersion
      : undefined;
  return (
    <details className="familyProfile">
      <summary>
        <UserRound /> Editar perfil y foto <ChevronDown />
      </summary>
      {profile && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            try {
              setProfile(
                await churchApi.saveProfile(
                  profile.name,
                  profile.instrument,
                  photo,
                ),
              );
              setPhoto(undefined);
              setStatus("Perfil actualizado.");
              await onSaved?.();
            } catch (error) {
              setStatus((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="profilePictureRow">
            <span className="familyAvatar profilePicture">
              {image ? <img src={image} alt="Tu foto de perfil" /> : <Camera />}
            </span>
            <div>
              <label>
                Foto de perfil
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy}
                  onChange={async (event) => {
                    const input = event.currentTarget;
                    const file = input.files?.[0];
                    if (!file) return;
                    setBusy(true);
                    try {
                      setPhoto(await compressPhoto(file));
                      setStatus("Foto lista para guardar.");
                    } catch (error) {
                      setStatus((error as Error).message);
                    } finally {
                      input.value = "";
                      setBusy(false);
                    }
                  }}
                />
              </label>
              {(profile.hasPhoto || photo) && photo !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setPhoto(null);
                    setStatus("Guarda el perfil para retirar la foto.");
                  }}
                >
                  Quitar foto
                </button>
              )}
              <small>Visible para los integrantes de tus iglesias.</small>
            </div>
          </div>
          <label>
            Nombre visible
            <input
              required
              maxLength={80}
              value={profile.name}
              onChange={(event) =>
                setProfile({ ...profile, name: event.target.value })
              }
            />
          </label>
          <label>
            Instrumento o función
            <input
              maxLength={80}
              value={profile.instrument}
              onChange={(event) =>
                setProfile({ ...profile, instrument: event.target.value })
              }
            />
          </label>
          <div className="row">
            <button className="primary" disabled={busy}>
              Guardar perfil
            </button>
            {profile.googleLinked ? (
              <span className="pill">Google vinculado</span>
            ) : (
              <button
                type="button"
                disabled={busy || !linkedAvailable}
                onClick={async () => {
                  setBusy(true);
                  try {
                    location.assign((await churchApi.google("link")).url);
                  } catch (error) {
                    setStatus((error as Error).message);
                    setBusy(false);
                  }
                }}
              >
                <Link /> Vincular Google
              </button>
            )}
          </div>
          {!linkedAvailable && !profile.googleLinked && (
            <small>
              Google está pendiente de configuración en este servidor.
            </small>
          )}
        </form>
      )}
      {status && (
        <p className="profileStatus" role="status">
          {status}
        </p>
      )}
    </details>
  );
}
