import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { sanitizePublicProfile, formatUserResponse, perfilesService } from '../services/perfiles.service.js'
import { getMusicalRoleSql } from '../utils/userRoleSql.js'
import { reportService } from '../services/report.service.js'

describe('Modulo de Perfiles, Sanitizacion y Roles Musicales', () => {
  it('debe eliminar campos sensibles al sanitizar un perfil publico para usuarios no administradores', () => {
    const rawProfile = {
      id: 'user-123',
      nickname: 'SynthProducer',
      firstName: 'Alex',
      lastName: 'Vance',
      role: 'Productor y Artista',
      location: 'Buenos Aires, Argentina',
      email: 'alex@privado.com',
      reportsCount: 2,
      status: 'Active',
      status_name: 'Active',
      statusId: 'status-uuid',
      accountRole: 'Usuario',
      fcmToken: 'secret-fcm-token',
      streetAddress: 'Av. Corrientes 1234',
      interestGenres: ['Synthwave', 'Techno'],
    }

    const sanitized = sanitizePublicProfile(rawProfile)

    assert.equal(sanitized.id, 'user-123')
    assert.equal(sanitized.nickname, 'SynthProducer')
    assert.equal(sanitized.role, 'Productor y Artista')
    assert.equal(sanitized.location, 'Buenos Aires, Argentina')
    assert.deepEqual(sanitized.interestGenres, ['Synthwave', 'Techno'])

    // Campos privados obligatoriamente omitidos
    assert.equal('email' in sanitized, false)
    assert.equal('reportsCount' in sanitized, false)
    assert.equal('status' in sanitized, false)
    assert.equal('status_name' in sanitized, false)
    assert.equal('statusId' in sanitized, false)
    assert.equal('accountRole' in sanitized, false)
    assert.equal('fcmToken' in sanitized, false)
    assert.equal('streetAddress' in sanitized, false)
  })

  it('debe formatear tracks, ubicacion y generos correctamente con formatUserResponse', () => {
    const formatted = formatUserResponse({
      id: 'u-1',
      nickname: 'LunaSol',
      status_name: 'Active',
      formattedAddress: 'Madrid, Espana',
      country: 'Espana',
      city: 'Madrid',
      genres: ['Ambient', 'Indie'],
      tracks: [
        {
          id: 't-1',
          title: 'Eclipse',
          plays: 1200,
          duration: '3:15',
          genre_name: 'Ambient',
          soundcloud_link: 'https://soundcloud.com/lunasol/eclipse',
        },
      ],
    })

    assert.ok(formatted)
    assert.equal(formatted.status, 'Active')
    assert.equal(formatted.location, 'Madrid, Espana')
    assert.deepEqual(formatted.interestGenres, ['Ambient', 'Indie'])
    assert.equal(formatted.tracks?.length, 1)
    assert.equal(formatted.tracks?.[0].soundcloudLink, 'https://soundcloud.com/lunasol/eclipse')
    assert.ok(String(formatted.tracks?.[0].plays).includes('reproducciones'))
  })

  it('debe generar una consulta SQL de rol musical que combine Productor y Artista e ignore Usuario', () => {
    const sql = getMusicalRoleSql('u1')

    assert.ok(sql.includes("BOOL_OR(r.name = 'Productor') AND BOOL_OR(r.name = 'Artista') THEN 'Productor y Artista'"))
    assert.ok(sql.includes("r.name IN ('Productor', 'Artista')"))
    assert.ok(sql.includes('ur."userId" = u1.id'))
    assert.ok(!sql.includes("'Usuario'"))
  })

  it('debe rechazar en perfilesService.updateUserStatus estados invalidos o sanciones sin justificacion', async () => {
    await assert.rejects(
      async () => {
        await perfilesService.updateUserStatus('admin-id', 'target-id', 'SuperAdmin', 'motivo')
      },
      /Estado de usuario invalido/
    )

    await assert.rejects(
      async () => {
        await perfilesService.updateUserStatus('admin-id', 'target-id', 'Suspended', '   ')
      },
      /justificacion de la suspension o sancion es obligatoria/
    )
  })

  it('debe rechazar en reportService.createReport reportes sin motivo o sin detalles', async () => {
    await assert.rejects(
      async () => {
        await reportService.createReport({
          targetName: 'UsuarioTest',
          reason: '',
          details: 'Detalle valido',
        })
      },
      /Motivo y detalles son obligatorios/
    )

    await assert.rejects(
      async () => {
        await reportService.createReport({
          targetName: 'UsuarioTest',
          reason: 'Spam',
          details: '   ',
        })
      },
      /Motivo y detalles son obligatorios/
    )
  })
})
