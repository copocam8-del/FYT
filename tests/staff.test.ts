import { beforeAll, describe, expect, it } from "vitest";
import { resetDatabase } from "./support/db";
import { createGym, createStaff } from "./support/fixtures";
import { rawDb } from "@/server/db/raw";
import { loadStaffContext, type ServiceContext } from "@/server/context";
import { createEmployee, inviteEmployee, setEmployeeActive, updateEmployee, updateRole } from "@/server/modules/staff/service";

let owner: ServiceContext;
let admin: ServiceContext;
let reception: ServiceContext;
let other: ServiceContext;

beforeAll(async () => {
  await resetDatabase();
  owner = (await createGym("Staff A")).ctx;
  other = (await createGym("Staff B")).ctx;
  admin = await createStaff(owner, "admin");
  reception = await createStaff(owner, "reception");
  // El administrador por defecto NO tiene staff.manage: se lo damos para probar los límites del rol Dueño.
  const adminRole = await owner.db.role.findFirstOrThrow({ where: { key: "admin" } });
  await owner.db.role.update({ where: { id: adminRole.id }, data: { permissions: [...adminRole.permissions, "staff.manage"] } });
  admin = (await loadStaffContext(admin.userId!, admin.tenantId))!;
});

describe("personal y roles", () => {
  it("recepción no puede administrar personal", async () => {
    await expect(createEmployee(reception, { firstName: "X", lastName: "Y" })).rejects.toThrow(/permiso/i);
  });

  it("un no-dueño no puede asignar el rol de dueño", async () => {
    const ownerRole = await owner.db.role.findFirstOrThrow({ where: { isOwner: true } });
    await expect(createEmployee(admin, { firstName: "X", lastName: "Y", roleId: ownerRole.id })).rejects.toThrow(/dueño/i);
  });

  it("no se puede usar un rol de otro gimnasio", async () => {
    const foreignRole = await other.db.role.findFirstOrThrow({ where: { key: "reception" } });
    await expect(createEmployee(owner, { firstName: "X", lastName: "Y", roleId: foreignRole.id })).rejects.toThrow(/Rol inválido/);
  });

  it("nadie se desactiva a sí mismo y siempre queda un dueño", async () => {
    await expect(setEmployeeActive(owner, owner.employeeId as string, false)).rejects.toThrow(/vos mismo/);
    const receptionRole = await owner.db.role.findFirstOrThrow({ where: { key: "reception" } });
    const me = await owner.db.employee.findUniqueOrThrow({ where: { id: owner.employeeId as string } });
    await expect(updateEmployee(owner, me.id, { firstName: me.firstName, lastName: me.lastName, roleId: receptionRole.id })).rejects.toThrow(/al menos un dueño/);
  });

  it("desactivar a un empleado le corta el acceso al panel", async () => {
    const e = await owner.db.employee.findFirstOrThrow({ where: { userId: reception.userId } });
    await setEmployeeActive(owner, e.id, false);
    expect(await loadStaffContext(reception.userId!, owner.tenantId)).toBeNull();
    await setEmployeeActive(owner, e.id, true);
    expect(await loadStaffContext(reception.userId!, owner.tenantId)).not.toBeNull();
  });

  it("el rol Dueño no se edita; al editar un rol se conservan permisos de módulos futuros", async () => {
    const ownerRole = await owner.db.role.findFirstOrThrow({ where: { isOwner: true } });
    await expect(updateRole(owner, ownerRole.id, { name: "X", permissions: [] })).rejects.toThrow(/no se puede modificar/);
    const rec = await owner.db.role.findFirstOrThrow({ where: { key: "reception" } });
    await updateRole(owner, rec.id, { name: "Recepción", permissions: ["members.view", "inventado.permiso"] });
    const after = await owner.db.role.findUniqueOrThrow({ where: { id: rec.id } });
    expect(after.permissions).toContain("members.view");
    expect(after.permissions).not.toContain("access.checkin");
    expect(after.permissions).toContain("sales.create"); // oculto: se conserva
    expect(after.permissions).not.toContain("inventado.permiso");
  });

  it("invitar vincula un usuario y devuelve el link de activación", async () => {
    const role = await owner.db.role.findFirstOrThrow({ where: { key: "trainer" } });
    const e = await createEmployee(owner, { firstName: "Profe", lastName: "Nuevo", email: "Profe.Nuevo@Test.local", roleId: role.id });
    const res = await inviteEmployee(owner, e.id);
    expect(res.link).toMatch(/\/activar\//);
    const linked = await rawDb.employee.findUniqueOrThrow({ where: { id: e.id }, include: { user: true } });
    expect(linked.user?.email).toBe("profe.nuevo@test.local");
  });
});
