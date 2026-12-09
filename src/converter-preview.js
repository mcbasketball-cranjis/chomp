import './style.css';
import {mountConverter} from './converter.js';
document.documentElement.dataset.productPreview='converter';
mountConverter({desktop:null,brand:'Chomp Convert',preview:true});
