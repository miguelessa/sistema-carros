import test from 'node:test'
import assert from 'node:assert/strict'
import { isAdminUser, isSupervisorUser, isStaffUser, normalizeProfile } from '../src/utils/roles.js'

test('privilégios exigem perfil ativo e autoridade do banco',()=>{
 assert.equal(isAdminUser({ativo:true,perfil:'operador',nivel:'admin'}),true)
 assert.equal(isAdminUser({ativo:false,perfil:'operador',nivel:'admin'}),false)
 assert.equal(isAdminUser({perfil:'operador',nivel:'admin'}),false)
 assert.equal(isStaffUser({ativo:false,perfil:'operador'}),false)
 assert.equal(isSupervisorUser({ativo:false,perfil:'supervisor'}),false)
 assert.equal(isSupervisorUser({ativo:true,perfil:'supervisor'}),true)
 const profile=normalizeProfile({ativo:true,perfil:'entregador',email:'admin@example.test'})
 assert.equal(profile.perfil,'entregador')
 assert.equal(isAdminUser(profile),false)
})
