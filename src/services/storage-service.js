"use strict";

// Armazenamento no "data folder" do proprio plugin (permissao padrao "plugin": nao pede acesso extra ao usuario).
const FILE_NAME = "ppm-settings.json";

async function getFolder() {
  const { localFileSystem } = require("uxp").storage;
  return localFileSystem.getDataFolder();
}

/** Devolve o objeto salvo, ou null se o arquivo ainda nao existe. Lanca erro em falhas reais. */
async function readJson() {
  const folder = await getFolder();
  let entry = null;
  try {
    entry = await folder.getEntry(FILE_NAME);
  } catch (e) {
    return null; // arquivo ainda nao existe
  }
  const text = await entry.read();
  try {
    return JSON.parse(text);
  } catch (e) {
    return null; // conteudo ilegivel: tratado como vazio (normalize cuida do resto)
  }
}

async function writeJson(obj) {
  const folder = await getFolder();
  let entry = null;
  try {
    entry = await folder.getEntry(FILE_NAME);
  } catch (e) {
    entry = await folder.createFile(FILE_NAME, { overwrite: true });
  }
  await entry.write(JSON.stringify(obj, null, 2));
}

module.exports = { readJson, writeJson, FILE_NAME };
